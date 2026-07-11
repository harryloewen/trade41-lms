import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import { fileURLToPath } from 'url';
import { PrismaClient } from '@prisma/client';
const UserRole = { MASTER: 'MASTER', ADMINISTRATOR: 'ADMINISTRATOR', TEACHER: 'TEACHER' };
const PaymentType = { CASH: 'CASH', CARD: 'CARD' };

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// When packaged with pkg, process.pkg is set and process.execPath is the .exe itself.
// Use the folder next to the .exe (or next to index.js in dev) as the writable data root,
// since the packaged snapshot itself is read-only at runtime.
const dataRoot = process.pkg ? path.dirname(process.execPath) : path.join(__dirname, '..');
process.env.DATABASE_URL ||= `file:${path.join(dataRoot, 'data.db')}`;

const prisma = new PrismaClient();
const app = express();
const uploads = path.join(dataRoot, 'uploads');
const receiptsDir = path.join(uploads, 'receipts');
fs.mkdirSync(receiptsDir, { recursive: true });
const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json());
app.use('/uploads', express.static(uploads));
const storage = multer.diskStorage({ destination: uploads, filename: (_r, f, cb) => cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${path.extname(f.originalname).toLowerCase()}`) });
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_r, f, cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(f.mimetype)) });
const secret = process.env.JWT_SECRET || 'development-only-change-me';
const auth = (roles) => async (req, res, next) => { try { const token = req.headers.authorization?.replace('Bearer ', ''); const payload = jwt.verify(token, secret); const user = await prisma.user.findUnique({ where: { id: payload.id } }); if (!user?.active || (roles && !roles.includes(user.role))) return res.sendStatus(403); req.user = user; next(); } catch { res.sendStatus(401); } };
const permit = (...roles) => auth(roles);
const asDate = (value) => value ? new Date(value) : undefined;
const number = (value) => value === '' || value == null ? undefined : Number(value);
const fail = (res, message, status = 400) => res.status(status).json({ error: message });

app.get('/api/setup/status', async (_req, res) => res.json({ needsSetup: (await prisma.user.count()) === 0 }));
app.post('/api/setup', async (req, res) => {
  if (await prisma.user.count()) return fail(res, 'Setup has already been completed.', 409);
  const { username, password } = req.body;
  if (!username || !password || password.length < 8) return fail(res, 'Username and an 8-character password are required.');
  const user = await prisma.user.create({ data: { username, passwordHash: await bcrypt.hash(password, 12), role: UserRole.MASTER } });
  res.status(201).json({ token: jwt.sign({ id: user.id }, secret, { expiresIn: '12h' }), user: { id: user.id, username, role: user.role } });
});
app.post('/api/auth/login', async (req, res) => { const user = await prisma.user.findUnique({ where: { username: req.body.username } }); if (!user?.active || !(await bcrypt.compare(req.body.password || '', user.passwordHash))) return fail(res, 'Invalid username or password.', 401); res.json({ token: jwt.sign({ id: user.id }, secret, { expiresIn: '12h' }), user: { id: user.id, username: user.username, role: user.role, teacherId: user.teacherId } }); });
app.get('/api/auth/me', auth(), (req, res) => res.json({ id: req.user.id, username: req.user.username, role: req.user.role, teacherId: req.user.teacherId }));
app.post('/api/uploads/photo', permit(UserRole.MASTER, UserRole.ADMINISTRATOR), upload.single('photo'), (req, res) => req.file ? res.status(201).json({ path: `/uploads/${req.file.filename}` }) : fail(res, 'A JPEG, PNG, or WebP image is required.'));

const resourceConfig = {
  teachers: { model: 'teacher', roles: [UserRole.MASTER], data: b => ({ name: b.name, active: b.active ?? true }) },
  'group-types': { model: 'groupType', roles: [UserRole.MASTER], data: b => ({ value: b.value, active: b.active ?? true }) },
  'result-types': { model: 'resultType', roles: [UserRole.MASTER], data: b => ({ value: b.value, active: b.active ?? true }) },
  reasons: { model: 'receiptReason', roles: [UserRole.MASTER], data: b => ({ value: b.value, amount: number(b.amount), active: b.active ?? true }) },
  'book-titles': { model: 'bookTitle', roles: [UserRole.MASTER], data: b => ({ name: b.name, active: b.active ?? true }) },
  books: { model: 'book', roles: [UserRole.MASTER], include: { bookTitle: true, student: true, receipt: true }, data: b => ({ bookTitleId: number(b.bookTitleId), studentId: number(b.studentId), soldAt: asDate(b.soldAt), active: b.active ?? true }) },
  students: { model: 'student', roles: [UserRole.MASTER, UserRole.ADMINISTRATOR], include: { memberships: { include: { group: { include: { groupType: true, teacher: true } } } }, results: { include: { resultType: true } }, books: { include: { bookTitle: true } }, receipts: true }, data: b => ({ lastName: b.lastName, firstName: b.firstName, birthdate: asDate(b.birthdate), region: b.region, hasContract: !!b.hasContract, photoPath: b.photoPath || null, mobile: b.mobile, active: b.active ?? true }) },
  groups: { model: 'group', roles: [UserRole.MASTER, UserRole.ADMINISTRATOR], include: { groupType: true, teacher: true, memberships: { include: { student: true } } }, data: b => ({ groupTypeId: number(b.groupTypeId), year: number(b.year), number: number(b.number), teacherId: number(b.teacherId), startDate: asDate(b.startDate), endDate: asDate(b.endDate), active: b.active ?? true }) },
  users: { model: 'user', roles: [UserRole.MASTER], include: { teacher: true }, data: b => ({ username: b.username, role: b.role, teacherId: number(b.teacherId), active: b.active ?? true }) }
};
for (const [route, cfg] of Object.entries(resourceConfig)) {
  app.get(`/api/${route}`, auth(), async (req, res) => { const teacherRead = req.user.role === UserRole.TEACHER && ['students', 'groups', 'result-types'].includes(route); if (!cfg.roles.includes(req.user.role) && !teacherRead) return res.sendStatus(403); const where = req.user.role === UserRole.TEACHER && route === 'groups' ? { teacherId: req.user.teacherId } : req.user.role === UserRole.TEACHER && route === 'students' ? { memberships: { some: { group: { teacherId: req.user.teacherId } } } } : {}; res.json(await prisma[cfg.model].findMany({ where, include: cfg.include, orderBy: { id: 'desc' } })); });
  app.get(`/api/${route}/:id`, auth(), async (req, res) => { const teacherRead = req.user.role === UserRole.TEACHER && ['students', 'groups', 'result-types'].includes(route); if (!cfg.roles.includes(req.user.role) && !teacherRead) return res.sendStatus(403); try { const item = await prisma[cfg.model].findUnique({ where: { id: Number(req.params.id) }, include: cfg.include }); if (!item) return res.sendStatus(404); if (req.user.role === UserRole.TEACHER && route === 'students' && !(await prisma.studentGroup.findFirst({ where: { studentId: item.id, group: { teacherId: req.user.teacherId } } }))) return res.sendStatus(403); res.json(item); } catch { res.sendStatus(404); } });
  app.post(`/api/${route}`, permit(...cfg.roles), async (req, res) => { try { const data = cfg.data(req.body); if (cfg.model === 'group' && (!Number.isInteger(data.number) || data.number < 1 || data.number > 50)) return fail(res, 'Group number must be between 1 and 50.'); if (cfg.model === 'book' && (!data.studentId !== !data.soldAt)) return fail(res, 'A book must have both a student and sale date, or neither.'); if (cfg.model === 'user') { if (!req.body.password || req.body.password.length < 8) return fail(res, 'Password must be at least 8 characters.'); data.passwordHash = await bcrypt.hash(req.body.password, 12); } res.status(201).json(await prisma[cfg.model].create({ data, include: cfg.include })); } catch (e) { fail(res, e.code === 'P2002' ? 'This value already exists.' : e.message); } });
  app.delete(`/api/${route}/:id`, permit(...cfg.roles), async (req, res) => { try { await prisma[cfg.model].delete({ where: { id: Number(req.params.id) } }); res.sendStatus(204); } catch (e) { fail(res, e.code === 'P2003' ? 'This item is in use and cannot be deleted.' : e.message, e.code === 'P2003' ? 409 : 400); } });  app.put(`/api/${route}/:id`, permit(...cfg.roles), async (req, res) => { try { const data = cfg.data(req.body); if (cfg.model === 'group' && (!Number.isInteger(data.number) || data.number < 1 || data.number > 50)) return fail(res, 'Group number must be between 1 and 50.'); if (cfg.model === 'book' && (!data.studentId !== !data.soldAt)) return fail(res, 'A book must have both a student and sale date, or neither.'); if (cfg.model === 'user' && req.body.password) data.passwordHash = await bcrypt.hash(req.body.password, 12); res.json(await prisma[cfg.model].update({ where: { id: Number(req.params.id) }, data, include: cfg.include })); } catch (e) { fail(res, e.code === 'P2002' ? 'This value already exists.' : e.message); } });
}

app.get('/api/memberships', permit(UserRole.MASTER, UserRole.ADMINISTRATOR), async (_req, res) => res.json(await prisma.studentGroup.findMany({ include: { student: true, group: { include: { groupType: true } } } })));
app.post('/api/memberships', permit(UserRole.MASTER, UserRole.ADMINISTRATOR), async (req, res) => { try { res.status(201).json(await prisma.studentGroup.create({ data: { groupId: number(req.body.groupId), studentId: number(req.body.studentId) } })); } catch { fail(res, 'Student is already in this group.'); } });
app.delete('/api/memberships/:groupId/:studentId', permit(UserRole.MASTER, UserRole.ADMINISTRATOR), async (req, res) => { await prisma.studentGroup.delete({ where: { groupId_studentId: { groupId: number(req.params.groupId), studentId: number(req.params.studentId) } } }); res.sendStatus(204); });

app.get('/api/results', auth(), async (req, res) => { const where = req.user.role === UserRole.TEACHER ? { student: { memberships: { some: { group: { teacherId: req.user.teacherId } } } } } : {}; res.json(await prisma.studentResult.findMany({ where, include: { student: true, resultType: true }, orderBy: { id: 'desc' } })); });
app.post('/api/results', permit(UserRole.MASTER, UserRole.TEACHER), async (req, res) => { const studentId = number(req.body.studentId); if (req.user.role === UserRole.TEACHER && !(await prisma.studentGroup.findFirst({ where: { studentId, group: { teacherId: req.user.teacherId } } }))) return res.sendStatus(403); res.status(201).json(await prisma.studentResult.create({ data: { studentId, resultTypeId: number(req.body.resultTypeId), value: req.body.value }, include: { student: true, resultType: true } })); });

function createPdf(receipt) { return new Promise((resolve, reject) => { const name = `receipt-${receipt.id}.pdf`; const file = path.join(receiptsDir, name); const doc = new PDFDocument({ margin: 48 }); const stream = fs.createWriteStream(file); doc.pipe(stream); const font = process.env.PDF_FONT_PATH || 'C:/Windows/Fonts/arial.ttf'; if (fs.existsSync(font)) doc.font(font); const labels = { title: 'Trade41 LMS — \u0420\u0430\u0441\u0438\u0434', student: '\u0414\u043e\u043d\u0438\u0448\u04b7\u04ef', group: '\u0413\u04ef\u0440\u04ef\u04b3', reason: '\u0410\u0441\u043e\u0441', amount: '\u041c\u0430\u0431\u043b\u0430\u0493', payment: '\u041f\u0430\u0440\u0434\u043e\u0445\u0442', date: '\u0421\u0430\u043d\u0430', book: '\u041a\u0438\u0442\u043e\u0431', cash: '\u043d\u0430\u049b\u0434', card: '\u043a\u0430\u0440\u0442\u0430', none: '—' }; doc.fontSize(20).text(labels.title); doc.moveDown(); for (const [label, value] of [['№', receipt.id], [labels.student, `${receipt.student.lastName} ${receipt.student.firstName}`], [labels.group, `${receipt.group.groupType.value}-${receipt.group.number}/${receipt.group.year}`], [labels.reason, receipt.reason.value], [labels.amount, receipt.amount.toString()], [labels.payment, receipt.payment === 'CASH' ? labels.cash : labels.card], [labels.date, receipt.date.toLocaleDateString()], [labels.book, receipt.book ? receipt.book.bookTitle.name : labels.none]]) doc.fontSize(12).text(`${label}: ${value}`); doc.end(); stream.on('finish', () => resolve(`/uploads/receipts/${name}`)); stream.on('error', reject); }); }
app.get('/api/receipts', permit(UserRole.MASTER), async (_req, res) => res.json(await prisma.receipt.findMany({ include: { student: true, reason: true, group: { include: { groupType: true } }, book: { include: { bookTitle: true } } }, orderBy: { id: 'desc' } })));
app.post('/api/receipts', permit(UserRole.MASTER), async (req, res) => { try { const data = { studentId: number(req.body.studentId), reasonId: number(req.body.reasonId), groupId: number(req.body.groupId), amount: number(req.body.amount), payment: req.body.payment === 'CARD' ? PaymentType.CARD : PaymentType.CASH, bookId: number(req.body.bookId), date: asDate(req.body.date) || new Date() }; if (data.bookId) { const book = await prisma.book.findUnique({ where: { id: data.bookId } }); if (!book || book.studentId || book.soldAt) return fail(res, 'Book does not exist or has already been sold.'); } const receipt = await prisma.$transaction(async tx => { const item = await tx.receipt.create({ data, include: { student: true, reason: true, group: { include: { groupType: true } }, book: { include: { bookTitle: true } } } }); if (data.bookId) await tx.book.update({ where: { id: data.bookId }, data: { studentId: data.studentId, soldAt: data.date } }); return item; }); const pdfPath = await createPdf(receipt); res.status(201).json(await prisma.receipt.update({ where: { id: receipt.id }, data: { pdfPath }, include: { student: true, reason: true, group: { include: { groupType: true } }, book: { include: { bookTitle: true } } } })); } catch (e) { fail(res, e.message); } });

app.get('/api/reports/summary', permit(UserRole.MASTER), async (req, res) => { const start = req.query.start ? new Date(req.query.start) : undefined; const end = req.query.end ? new Date(`${req.query.end}T23:59:59`) : undefined; const where = start || end ? { date: { gte: start, lte: end } } : {}; const [receipts, books, groups, results] = await Promise.all([prisma.receipt.findMany({ where, include: { reason: true } }), prisma.book.findMany({ include: { bookTitle: true, student: true } }), prisma.group.findMany({ include: { groupType: true, memberships: true } }), prisma.studentResult.findMany({ include: { student: true, resultType: true } })]); const totals = receipts.reduce((sum, r) => sum + Number(r.amount), 0); res.json({ totals, receiptsByReason: Object.values(receipts.reduce((a, r) => { const key = r.reason.value; a[key] = a[key] || { label: key, total: 0 }; a[key].total += Number(r.amount); return a; }, {})), books, groups: groups.map(g => ({ id: g.id, name: `${g.groupType.value}-${g.number}/${g.year}`, students: g.memberships.length })), results }); });
app.use((err, _req, res, _next) => { if (err instanceof multer.MulterError) return fail(res, err.message); console.error(err); fail(res, 'Unexpected server error.', 500); });

// Serve the built Vue client (client/dist) and fall back to index.html for Vue Router routes.
app.use(express.static(clientDist));
app.get('*', (req, res, next) => req.path.startsWith('/api') ? next() : res.sendFile(path.join(clientDist, 'index.html')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, async () => {
  console.log(`Trade41 LMS running at http://localhost:${PORT}`);
  if (process.pkg) { const open = (await import('open')).default; open(`http://localhost:${PORT}`); }
});

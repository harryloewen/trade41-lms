<script setup>
import { onMounted, ref } from 'vue';
import { api } from '../api';
import { useAuthStore } from '../stores/auth';

const auth = useAuthStore();
const props = defineProps(['studentId', 'onBack']);

const student = ref(null);
const receipts = ref([]);
const error = ref('');
const saving = ref(false);
const editing = ref(false);
const photo = ref(null);

const form = ref({
  lastName: '',
  firstName: '',
  birthdate: '',
  region: '',
  mobile: '',
  hasContract: false,
  photoPath: ''
});

async function loadStudent() {
  try {
    const data = await api(`/students/${props.studentId}`);
    student.value = data;
    form.value = {
      lastName: data.lastName,
      firstName: data.firstName,
      birthdate: data.birthdate.slice(0, 10),
      region: data.region,
      mobile: data.mobile,
      hasContract: data.hasContract,
      photoPath: data.photoPath
    };
  } catch (e) {
    error.value = e.message;
  }
}

async function loadReceipts() {
  try {
    const allReceipts = await api('/receipts');
    receipts.value = allReceipts.filter(r => r.studentId === parseInt(props.studentId));
  } catch (e) {
    error.value = e.message;
  }
}

async function saveStudent() {
  saving.value = true;
  error.value = '';
  try {
    if (photo.value) {
      const fd = new FormData();
      fd.append('photo', photo.value);
      form.value.photoPath = (await api('/uploads/photo', { method: 'POST', body: fd })).path;
    }
    const updated = await api(`/students/${props.studentId}`, {
      method: 'PUT',
      body: JSON.stringify(form.value)
    });
    student.value = updated;
    editing.value = false;
    photo.value = null;
  } catch (e) {
    error.value = e.message;
  } finally {
    saving.value = false;
  }
}

async function removeFromGroup(groupId) {
  if (!confirm('Remove student from this group?')) return;
  try {
    await api(`/memberships/${groupId}/${props.studentId}`, { method: 'DELETE' });
    student.value.memberships = student.value.memberships.filter(m => m.groupId !== groupId);
  } catch (e) {
    error.value = e.message;
  }
}

function cancelEdit() {
  editing.value = false;
  photo.value = null;
  error.value = '';
  loadStudent();
}

onMounted(() => {
  loadStudent();
  if (auth.user?.role === 'MASTER') loadReceipts();
});
</script>

<template>
  <div class="student-detail" v-if="student">
    <div class="toolbar">
      <button class="secondary" @click="onBack">← Бозгашт</button>
      <h2>{{ student.lastName }} {{ student.firstName }}</h2>
    </div>

    <div class="panel">
      <!-- Student Info Section -->
      <div class="section">
        <div class="info-with-photo">
          <form v-if="!editing" class="grid">
            <h3>Маълумоти Шахси</h3>
            <div>
              <label>Насаб</label>
              <p>{{ student.lastName }}</p>
            </div>
            <div>
              <label>Ном</label>
              <p>{{ student.firstName }}</p>
            </div>
            <div>
              <label>Таваллуд</label>
              <p>{{ student.birthdate?.slice(0, 10) }}</p>
            </div>
            <div>
              <label>Маҳалла</label>
              <p>{{ student.region }}</p>
            </div>
            <div>
              <label>Мобил</label>
              <p>{{ student.mobile }}</p>
            </div>
            <div>
              <label>Шартнома</label>
              <p>{{ student.hasContract ? 'Ҳа' : 'Не' }}</p>
            </div>
            <button v-if="auth.user?.role === 'MASTER'" type="button" @click="editing = true" class="secondary">Тағйир</button>
          </form>

          <form v-else class="grid" @submit.prevent="saveStudent">
            <h3>Маълумоти Шахси</h3>
            <label>Насаб<input v-model="form.lastName" required></label>
            <label>Ном<input v-model="form.firstName" required></label>
            <label>Таваллуд<input v-model="form.birthdate" type="date" required></label>
            <label>Маҳалла<input v-model="form.region" required></label>
            <label>Мобил<input v-model="form.mobile" required></label>
            <label>Фото<input type="file" accept="image/png,image/jpeg,image/webp" @change="photo = $event.target.files[0]"></label>
            <label><input v-model="form.hasContract" type="checkbox">Шартнома дорад</label>
            <div class="button-group">
              <button :disabled="saving">{{ saving ? '...' : 'Сохтан' }}</button>
              <button type="button" class="secondary" @click="cancelEdit">Бекор</button>
            </div>
          </form>

          <div class="photo-container">
            <img v-if="student.photoPath" :src="student.photoPath" alt="Student photo" class="student-photo">
            <div v-else class="no-photo">Фото надорад</div>
          </div>
        </div>

        <p v-if="error" class="error">{{ error }}</p>
      </div>

      <!-- Groups Section -->
      <div class="section">
        <h3>Гурӯҳҳо<span> ({{ student.memberships?.length || 0 }})</span></h3>
        <table v-if="student.memberships?.length">
          <thead>
            <tr>
              <th>Гурӯҳ</th>
              <th>Намуди Гурӯҳ</th>
              <th>Муаллим</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in student.memberships" :key="m.groupId">
              <td>{{ m.group.groupType.value }}-{{ m.group.number }}/{{ m.group.year }}</td>
              <td>{{ m.group.groupType.value }}</td>
              <td>{{ m.group.teacher?.name || '—' }}</td>
              <td class="actions">
                <button v-if="auth.user?.role === 'MASTER'" class="danger small" @click="removeFromGroup(m.groupId)">Бардошт</button>
              </td>
            </tr>
          </tbody>
        </table>
        <p v-else class="info">Ҳеч гурӯҳи дар нам назаред</p>
      </div>

      <!-- Results Section -->
      <div class="section">
        <h3>Натиҷаҳо<span> ({{ student.results?.length || 0 }})</span></h3>
        <table v-if="student.results?.length">
          <thead>
            <tr>
              <th>Намуди Натиҷа</th>
              <th>Арзиш</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in student.results" :key="r.id">
              <td>{{ r.resultType?.value || '—' }}</td>
              <td>{{ r.value }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="info">Ҳеч натиҷаи дар нам назаред</p>
      </div>

      <!-- Receipts Section -->
      <div v-if="auth.user?.role === 'MASTER'" class="section">
        <h3>Расидҳо<span> ({{ receipts?.length || 0 }})</span></h3>
        <table v-if="receipts?.length">
          <thead>
            <tr>
              <th>№</th>
              <th>Сана</th>
              <th>Асос</th>
              <th>Гурӯҳ</th>
              <th>Маблағ</th>
              <th>Намуди Парда</th>
              <th>Китоб</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in receipts" :key="r.id">
              <td>{{ r.id }}</td>
              <td>{{ r.date?.slice(0, 10) }}</td>
              <td>{{ r.reason?.value || '—' }}</td>
              <td>{{ r.group ? `${r.group.groupType.value}-${r.group.number}/${r.group.year}` : '—' }}</td>
              <td>{{ r.amount }}</td>
              <td>{{ r.payment === 'CASH' ? 'Нақд' : 'Карта' }}</td>
              <td>{{ r.book?.bookTitle?.name || '—' }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="info">Ҳеч расиди дар нам назаред</p>
      </div>

      <!-- Books Section -->
      <div class="section">
        <h3>Китобҳо<span> ({{ student.books?.length || 0 }})</span></h3>
        <table v-if="student.books?.length">
          <thead>
            <tr>
              <th>Китоб</th>
              <th>Қимат</th>
              <th>Санаи Фурӯшиш</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="b in student.books" :key="b.id">
              <td>{{ b.bookTitle?.name || '—' }}</td>
              <td>{{ b.price || '—' }}</td>
              <td>{{ b.soldAt?.slice(0, 10) || '—' }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="info">Ҳеч китоби дар нам назаред</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.student-detail {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.toolbar h2 {
  margin: 0;
  flex: 1;
}

.panel {
  display: flex;
  flex-direction: column;
  gap: 2rem;
}

.section {
  background: #f5f5f5;
  padding: 1.5rem;
  border-radius: 4px;
}

.section h3 {
  margin: 0 0 1rem 0;
  font-size: 1.1rem;
  border-bottom: 2px solid #ddd;
  padding-bottom: 0.5rem;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 1rem;
  margin-bottom: 1rem;
}

.grid label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.grid label input,
.grid label select {
  padding: 0.5rem;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 1rem;
}

.grid > div {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.grid > div label {
  font-weight: bold;
  color: #666;
  font-size: 0.9rem;
}

.grid > div p {
  padding: 0.5rem;
  background: white;
  border-radius: 4px;
  border: 1px solid #ddd;
  margin: 0;
}

table {
  width: 100%;
  border-collapse: collapse;
  background: white;
  margin-bottom: 1rem;
}

thead {
  background: #f0f0f0;
  font-weight: bold;
}

th, td {
  padding: 0.75rem;
  text-align: left;
  border-bottom: 1px solid #ddd;
}

th {
  background: #f0f0f0;
  font-weight: bold;
}

tbody tr:hover {
  background: #fafafa;
}

.actions {
  text-align: right;
}

button {
  padding: 0.5rem 1rem;
  background: #0066cc;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 0.9rem;
}

button:hover {
  background: #0052a3;
}

button:disabled {
  background: #ccc;
  cursor: not-allowed;
}

button.secondary {
  background: #666;
}

button.secondary:hover {
  background: #555;
}

button.danger {
  background: #cc0000;
}

button.danger:hover {
  background: #990000;
}

button.small {
  padding: 0.35rem 0.75rem;
  font-size: 0.85rem;
}

.button-group {
  display: flex;
  gap: 0.5rem;
  grid-column: 1 / -1;
}

.error {
  color: #cc0000;
  background: #ffe6e6;
  padding: 0.75rem;
  border-radius: 4px;
  margin: 0;
}

.info {
  color: #666;
  font-style: italic;
  margin: 0;
}
</style>

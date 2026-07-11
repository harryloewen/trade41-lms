<script setup>
import { onMounted, ref, computed } from "vue";
import { api } from "../api";
import { useAuthStore } from "../stores/auth";
const auth = useAuthStore();
const props = defineProps(["onShowDetail"]);
const rows = ref([]),
  q = ref(""),
  error = ref(""),
  editing = ref(null),
  photo = ref(null);
const blank = () => ({
  lastName: "",
  firstName: "",
  birthdate: "",
  region: "",
  mobile: "",
  hasContract: false,
  photoPath: "",
});
const form = ref(blank());
const shown = computed(() =>
  rows.value.filter((s) =>
    `${s.lastName} ${s.firstName} ${s.mobile}`
      .toLowerCase()
      .includes(q.value.toLowerCase())
  )
);
async function load() {
  rows.value = await api("/students");
}
async function save() {
  try {
    if (photo.value) {
      const fd = new FormData();
      fd.append("photo", photo.value);
      form.value.photoPath = (
        await api("/uploads/photo", { method: "POST", body: fd })
      ).path;
    }
    const method = editing.value ? "PUT" : "POST";
    await api(`/students${editing.value ? "/" + editing.value : ""}`, {
      method,
      body: JSON.stringify(form.value),
    });
    cancel();
    load();
  } catch (e) {
    error.value = e.message;
  }
}
function edit(r) {
  editing.value = r.id;
  form.value = { ...r, birthdate: r.birthdate.slice(0, 10) };
  photo.value = null;
}
function cancel() {
  editing.value = null;
  form.value = blank();
  photo.value = null;
  error.value = "";
}
async function removeStudent(r) {
  const dependencies = [];
  if (r.memberships?.length) dependencies.push(`${r.memberships.length} гурӯҳ`);
  if (r.results?.length) dependencies.push(`${r.results.length} натиҷа`);
  if (r.books?.length) dependencies.push(`${r.books.length} китоб`);
  if (r.receipts?.length) dependencies.push(`${r.receipts.length} расид`);
  const warning = dependencies.length
    ? `Ин донишҷӯ ба ${dependencies.join(
        ", "
      )} вобаста аст. Ҳатто агар тасдиқ кунед, сервер метавонад ҳазфро боздорад.`
    : "Delete this student?";
  if (!confirm(warning)) return;
  try {
    await api(`/students/${r.id}`, { method: "DELETE" });
    await load();
  } catch (e) {
    error.value = e.message;
  }
}
onMounted(load);
</script>
<template>
  <div class="toolbar">
    <h2>Донишҷӯён</h2>
    <input v-model="q" placeholder="Ҷустуҷӯ..." />
  </div>
  <div class="panel">
    <form class="grid" @submit.prevent="save">
      <label>Насаб<input v-model="form.lastName" required /></label
      ><label>Ном<input v-model="form.firstName" required /></label
      ><label>Таваллуд<input v-model="form.birthdate" type="date" required /></label
      ><label>Маҳалла<input v-model="form.region" required /></label
      ><label>Мобил<input v-model="form.mobile" required /></label
      ><label
        >Фото<input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          capture="user"
          @change="photo = $event.target.files[0]" /></label
      ><label><input v-model="form.hasContract" type="checkbox" />Шартнома дорад</label
      ><button>{{ editing ? "Навсозӣ" : "Илова кардан" }}</button
      ><button v-if="editing" type="button" class="secondary" @click="cancel">
        Бекор
      </button>
    </form>
    <p v-if="error" class="error">{{ error }}</p>
  </div>
  <table>
    <thead>
      <tr>
        <th>Фото</th>
        <th>Ном</th>
        <th>Таваллуд</th>
        <th>Маҳалла</th>
        <th>Мобил</th>
        <th></th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="r in shown" :key="r.id">
        <td>
          <img
            v-if="r.photoPath"
            :src="'http://localhost:3000' + r.photoPath"
            width="34"
          />
        </td>
        <td>
          <button class="link-button" @click="props.onShowDetail?.(r.id)">
            {{ r.lastName }} {{ r.firstName }}
          </button>
        </td>
        <td>{{ r.birthdate?.slice(0, 10) }}</td>
        <td>{{ r.region }}</td>
        <td>{{ r.mobile }}</td>
        <td class="actions">
          <button class="secondary" @click="edit(r)">Тағйир</button
          ><button
            v-if="auth.user?.role === 'MASTER'"
            class="danger"
            @click="removeStudent(r)"
          >
            Нест кардан
          </button>
        </td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
.link-button {
  background: none;
  border: none;
  color: #0066cc;
  cursor: pointer;
  padding: 0;
  font-size: inherit;
  text-decoration: underline;
}

.link-button:hover {
  color: #0052a3;
}
</style>

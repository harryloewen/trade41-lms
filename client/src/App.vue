<script setup>
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { api } from "./api";
import { useAuthStore } from "./stores/auth";
import { language, setLanguage, translatePage } from "./i18n";
const auth = useAuthStore();
const page = ref("students");
const detailStudentId = ref(null);
const setup = ref(false);
const busy = ref(false);
const message = ref("");
const username = ref("");
const password = ref("");
const loading = ref(false);
const showDetailView = (studentId) => {
  loading.value = true;
  detailStudentId.value = studentId;
};
const backFromDetail = () => {
  loading.value = true;
  detailStudentId.value = null;
};
const navigateTo = (pageKey) => {
  if (detailStudentId.value) {
    loading.value = true;
    detailStudentId.value = null;
  }
  page.value = pageKey;
};
const links = computed(() => {
  const all = [
    { key: "students", label: "Донишҷӯён", roles: ["MASTER", "ADMINISTRATOR"] },
    { key: "groups", label: "Гурӯҳҳо", roles: ["MASTER", "ADMINISTRATOR", "TEACHER"] },
    { key: "results", label: "Натиҷаҳо", roles: ["MASTER", "TEACHER"] },
    { key: "receipts", label: "Расидҳо", roles: ["MASTER"] },
    { key: "books", label: "Китобҳо", roles: ["MASTER"] },
    { key: "reports", label: "Ҳисоботҳо", roles: ["MASTER"] },
    { key: "references", label: "Маълумотномаҳо", roles: ["MASTER"] },
    { key: "users", label: "Корбарон", roles: ["MASTER"] },
  ];
  return all.filter((x) => x.roles.includes(auth.user?.role));
});
async function start() {
  setup.value = (await api("/setup/status")).needsSetup;
}
async function submitAuth() {
  busy.value = true;
  message.value = "";
  try {
    auth.login(
      await api(setup.value ? "/setup" : "/auth/login", {
        method: "POST",
        body: JSON.stringify({ username: username.value, password: password.value }),
      })
    );
  } catch (e) {
    message.value = e.message;
  } finally {
    busy.value = false;
  }
}
function toggleLanguage() {
  setLanguage(language.value === "en" ? "tg" : "en");
}
let observer;
let pending = false;
function applyTranslations() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    observer?.disconnect();
    translatePage();
    observer?.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  });
}
onMounted(async () => {
  await start();
  await nextTick();
  observer = new MutationObserver(applyTranslations);
  applyTranslations();
});
watch([page, language], async () => {
  await nextTick();
  applyTranslations();
});

watch(page, async () => {
  loading.value = true;
  await nextTick();
  setTimeout(() => {
    loading.value = false;
  }, 100);
});

watch(detailStudentId, async () => {
  await nextTick();
  setTimeout(() => {
    loading.value = false;
  }, 100);
});
</script>
<template>
  <main v-if="!auth.user" class="auth">
    <section class="card">
      <button class="language floating" @click="toggleLanguage">
        {{ language === "tg" ? "English" : "Тоҷикӣ" }}
      </button>
      <h1>Trade41 LMS</h1>
      <p>{{ setup ? "Сохтани ҳисоби аввалини Master" : "Воридшавӣ ба система" }}</p>
      <form @submit.prevent="submitAuth">
        <label>Номи корбар<input v-model="username" required autofocus /></label
        ><label
          >Парол<input v-model="password" type="password" minlength="8" required
        /></label>
        <p v-if="message" class="error">{{ message }}</p>
        <button :disabled="busy">
          {{ busy ? "..." : setup ? "Эҷод кардан" : "Ворид шудан" }}
        </button>
      </form>
    </section>
  </main>
  <main v-else class="shell">
    <aside>
      <h1>Trade41</h1>
      <button class="language" @click="toggleLanguage">
        {{ language === "tg" ? "English" : "Тоҷикӣ" }}
      </button>
      <p>{{ auth.user.username }} · {{ auth.user.role }}</p>
      <button
        v-for="link in links"
        :key="link.key"
        :class="{ active: page === link.key && !detailStudentId }"
        @click="navigateTo(link.key)"
      >
        {{ link.label }}</button
      ><button class="logout" @click="auth.logout()">Баромадан</button>
    </aside>
    <section class="content">
      <div v-if="loading" class="spinner-overlay"><div class="spinner"></div></div>
      <StudentDetailView
        v-if="detailStudentId"
        :studentId="detailStudentId"
        :onBack="backFromDetail"
      /><StudentsView
        v-else-if="page === 'students'"
        :onShowDetail="showDetailView"
      /><GroupsView
        v-else-if="page === 'groups'"
        :teacher="auth.user.teacherId"
      /><ResultsView v-else-if="page === 'results'" /><ReceiptsView
        v-else-if="page === 'receipts'"
      /><BooksView v-else-if="page === 'books'" /><ReportsView
        v-else-if="page === 'reports'"
      /><ReferencesView v-else-if="page === 'references'" /><UsersView
        v-else-if="page === 'users'"
      />
    </section>
  </main>
</template>
<script>
import StudentsView from "./views/StudentsView.vue";
import StudentDetailView from "./views/StudentDetailView.vue";
import GroupsView from "./views/GroupsView.vue";
import ResultsView from "./views/ResultsView.vue";
import ReceiptsView from "./views/ReceiptsView.vue";
import BooksView from "./views/BooksView.vue";
import ReportsView from "./views/ReportsView.vue";
import ReferencesView from "./views/ReferencesView.vue";
import UsersView from "./views/UsersView.vue";
export default {
  components: {
    StudentsView,
    StudentDetailView,
    GroupsView,
    ResultsView,
    ReceiptsView,
    BooksView,
    ReportsView,
    ReferencesView,
    UsersView,
  },
};
</script>

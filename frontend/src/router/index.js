import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { roleHome } from '@/utils/roles';

const PublicLayout = () => import('@/layouts/PublicLayout.vue');
const AppLayout = () => import('@/layouts/AppLayout.vue');

const CUSTOMER_ROLES = ['household', 'umkm'];

export const routes = [
  {
    path: '/',
    component: PublicLayout,
    children: [
      { path: '', name: 'home', component: () => import('@/views/landing/LandingView.vue'), meta: { title: 'Ubah minyak jelantah jadi saldo dan poin hijau' } },
      { path: 'masuk', name: 'login', component: () => import('@/views/auth/LoginView.vue'), meta: { title: 'Masuk', guestOnly: true } },
      { path: 'daftar', name: 'register', component: () => import('@/views/auth/RegisterView.vue'), meta: { title: 'Daftar', guestOnly: true } },
      { path: 'mitra/:slug', name: 'merchant', component: () => import('@/views/public/MerchantPublic.vue'), meta: { title: 'Green Merchant' } },
      { path: 'tidak-diizinkan', name: 'forbidden', component: () => import('@/views/system/ForbiddenView.vue'), meta: { title: 'Akses ditolak' } },
    ],
  },
  {
    path: '/customer',
    component: AppLayout,
    meta: { requiresAuth: true, roles: CUSTOMER_ROLES },
    children: [
      { path: '', name: 'customer-home', component: () => import('@/views/customer/CustomerHome.vue'), meta: { title: 'Beranda' } },
      { path: 'setoran', name: 'deposit-list', component: () => import('@/views/customer/DepositList.vue'), meta: { title: 'Setoran saya' } },
      { path: 'setoran/baru', name: 'deposit-new', component: () => import('@/views/customer/DepositNew.vue'), meta: { title: 'Ajukan setoran' } },
      { path: 'setoran/:id', name: 'deposit-detail', component: () => import('@/views/customer/DepositDetail.vue'), meta: { title: 'Detail setoran' } },
      { path: 'dompet', name: 'wallet', component: () => import('@/views/customer/WalletView.vue'), meta: { title: 'Dompet' } },
      { path: 'reward', name: 'rewards', component: () => import('@/views/customer/RewardsView.vue'), meta: { title: 'Reward' } },
      { path: 'usaha', name: 'business-profile', component: () => import('@/views/customer/BusinessProfile.vue'), meta: { title: 'Profil usaha', roles: ['umkm'] } },
    ],
  },
  {
    path: '/courier',
    component: AppLayout,
    meta: { requiresAuth: true, roles: ['courier'] },
    children: [
      { path: '', name: 'courier-home', component: () => import('@/views/courier/CourierHome.vue'), meta: { title: 'Beranda Kurir' } },
      { path: 'tugas', name: 'task-list', component: () => import('@/views/courier/TaskList.vue'), meta: { title: 'Tugas' } },
      { path: 'tugas/:id', name: 'task-detail', component: () => import('@/views/courier/TaskDetail.vue'), meta: { title: 'Detail tugas' } },
    ],
  },
  {
    path: '/admin',
    component: AppLayout,
    meta: { requiresAuth: true, roles: ['admin'] },
    children: [
      { path: '', name: 'admin-home', component: () => import('@/views/admin/AdminHome.vue'), meta: { title: 'Beranda Admin' } },
      { path: 'transaksi', name: 'admin-deposits', component: () => import('@/views/admin/DepositsAdmin.vue'), meta: { title: 'Transaksi setoran' } },
      { path: 'penarikan', name: 'admin-withdrawals', component: () => import('@/views/admin/WithdrawalsAdmin.vue'), meta: { title: 'Penarikan dana' } },
      { path: 'voucher', name: 'admin-vouchers', component: () => import('@/views/admin/VouchersAdmin.vue'), meta: { title: 'Voucher' } },
      // "kelola" adalah rute INDUK (tanpa komponen) agar tab "Kelola" menyala di semua halaman anaknya.
      {
        path: 'kelola',
        children: [
          { path: '', name: 'admin-manage', component: () => import('@/views/admin/ManageHub.vue'), meta: { title: 'Kelola' } },
          { path: 'pengaturan', name: 'admin-settings', component: () => import('@/views/admin/SettingsAdmin.vue'), meta: { title: 'Pengaturan' } },
          { path: 'titik', name: 'admin-droppoints', component: () => import('@/views/admin/DropPointsAdmin.vue'), meta: { title: 'Titik pengumpulan' } },
          { path: 'reward', name: 'admin-rewards', component: () => import('@/views/admin/RewardsAdmin.vue'), meta: { title: 'Kelola reward' } },
          { path: 'staf', name: 'admin-staff', component: () => import('@/views/admin/StaffAdmin.vue'), meta: { title: 'Akun staf' } },
        ],
      },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    component: PublicLayout,
    children: [{ path: '', name: 'not-found', component: () => import('@/views/system/NotFoundView.vue'), meta: { title: 'Halaman tidak ditemukan' } }],
  },
];

export function createAppRouter(history = createWebHistory()) {
  const router = createRouter({
    history,
    routes,
    scrollBehavior(to, from, saved) {
      if (saved) return saved;
      if (to.hash) return { el: to.hash, behavior: 'smooth', top: 80 };
      return { top: 0 };
    },
  });

  router.beforeEach(async (to) => {
    const auth = useAuthStore();
    await auth.init(); // pulihkan sesi dari token tersimpan (sekali)

    const requiresAuth = to.matched.some((r) => r.meta.requiresAuth);
    if (requiresAuth && !auth.isAuthenticated) {
      return { name: 'login', query: { redirect: to.fullPath } };
    }

    // SEMUA rute di rantai (induk dan anak) yang membatasi role harus meloloskan role pengguna.
    // (Membaca hanya yang pertama akan mengabaikan batasan anak, mis. /customer/usaha khusus UMKM.)
    if (!to.matched.every((r) => !r.meta.roles || r.meta.roles.includes(auth.role))) {
      return { name: 'forbidden' };
    }

    if (to.matched.some((r) => r.meta.guestOnly) && auth.isAuthenticated) {
      return roleHome(auth.role);
    }
    return true;
  });

  router.afterEach((to) => {
    const title = to.meta.title;
    document.title = title ? `${title} · JelantahKu` : 'JelantahKu';
  });

  return router;
}

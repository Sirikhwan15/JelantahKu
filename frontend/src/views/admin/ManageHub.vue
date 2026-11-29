<script setup>
import { RouterLink } from 'vue-router';
import { Gift, Receipt, Store, UserPlus } from 'lucide-vue-next';

const items = [
  { to: '/admin/kelola/pengaturan', icon: Receipt, title: 'Pengaturan', text: 'Harga beli, poin per liter, ambang badge, penarikan minimal, dan faktor dampak.' },
  { to: '/admin/kelola/titik', icon: Store, title: 'Titik pengumpulan', text: 'Tambah, ubah, dan nonaktifkan titik antar mitra.' },
  { to: '/admin/kelola/reward', icon: Gift, title: 'Reward', text: 'Kelola katalog penukaran Green Points dan stoknya.' },
  { to: '/admin/kelola/staf', icon: UserPlus, title: 'Akun staf', text: 'Buat akun kurir atau admin baru.' },
];
</script>

<template>
  <div>
    <h1 class="text-2xl font-extrabold sm:text-3xl">Kelola</h1>
    <p class="mt-1 text-muted">Pengaturan dan data master JelantahKu.</p>
    <ul class="mt-6 grid gap-4 sm:grid-cols-2">
      <li v-for="i in items" :key="i.to">
        <RouterLink :to="i.to" class="card flex h-full gap-4 p-5 transition-colors duration-150 hover:border-brand-700">
          <span class="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-800"><component :is="i.icon" class="size-6" aria-hidden="true" /></span>
          <span><span class="block text-lg font-bold">{{ i.title }}</span><span class="block text-muted">{{ i.text }}</span></span>
        </RouterLink>
      </li>
    </ul>
  </div>
</template>

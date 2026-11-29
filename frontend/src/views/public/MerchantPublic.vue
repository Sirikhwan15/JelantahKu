<script setup>
import { onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { BadgeCheck, Droplets, Leaf, MapPin, Mail, Phone, Store } from 'lucide-vue-next';
import AppButton from '@/components/ui/AppButton.vue';
import StatCard from '@/components/shared/StatCard.vue';
import { api } from '@/services/api';
import { formatDate, formatKg, formatLiters, formatNumber } from '@/utils/format';

const route = useRoute();
const profile = ref(null);
const loading = ref(true);
const notFound = ref(false);
const error = ref('');

async function load() {
  loading.value = true;
  notFound.value = false;
  error.value = '';
  profile.value = null;
  try {
    const data = await api.get(`/public/umkm/${encodeURIComponent(route.params.slug)}`, { auth: false });
    profile.value = data.profile;
    document.title = `${data.profile.businessName} · Green Merchant · JelantahKu`;
  } catch (err) {
    if (err.status === 404 || err.status === 400) {
      notFound.value = true;
      document.title = 'Mitra tidak ditemukan · JelantahKu';
    } else error.value = err.message;
  } finally {
    loading.value = false;
  }
}

onMounted(load);
watch(() => route.params.slug, load);
</script>

<template>
  <section class="container-page max-w-3xl py-10 sm:py-14">
    <div v-if="loading" class="card h-64 animate-pulse motion-reduce:animate-none bg-line/60" aria-busy="true" aria-label="Memuat profil mitra"></div>

    <div v-else-if="notFound" class="card p-8 text-center">
      <span class="mx-auto flex size-14 items-center justify-center rounded-2xl bg-brand-100 text-brand-800"><Store class="size-7" aria-hidden="true" /></span>
      <h1 class="mt-4 text-2xl font-extrabold">Mitra tidak ditemukan</h1>
      <p class="mt-2 text-muted">Tautan ini tidak ada, atau usaha tersebut belum memiliki Green Merchant Badge.</p>
      <AppButton to="/" class="mt-5">Ke beranda</AppButton>
    </div>

    <div v-else-if="error" class="card p-8 text-center" role="alert">
      <p>{{ error }}</p>
      <AppButton variant="secondary" class="mt-4" @click="load">Coba lagi</AppButton>
    </div>

    <article v-else-if="profile">
      <p class="inline-flex items-center gap-2 rounded-full bg-accent-100 px-3 py-1 text-sm font-bold text-accent-900"><BadgeCheck class="size-4" aria-hidden="true" /> Green Merchant terverifikasi</p>
      <h1 class="mt-3 text-3xl font-extrabold sm:text-4xl">{{ profile.businessName }}</h1>
      <p v-if="profile.businessType" class="mt-1 text-lg text-muted">{{ profile.businessType }}</p>
      <p v-if="profile.description" class="mt-4 whitespace-pre-line text-lg">{{ profile.description }}</p>

      <section aria-labelledby="kontak" class="card mt-6 p-5">
        <h2 id="kontak" class="font-bold">Informasi usaha</h2>
        <ul class="mt-3 space-y-2">
          <li v-if="profile.address" class="flex items-start gap-3"><MapPin class="mt-0.5 size-5 shrink-0 text-brand-800" aria-hidden="true" /><span>{{ profile.address }}</span></li>
          <li v-if="profile.contactPhone" class="flex items-center gap-3"><Phone class="size-5 shrink-0 text-brand-800" aria-hidden="true" /><a :href="`tel:${profile.contactPhone}`" class="font-semibold text-brand-800 underline underline-offset-4">{{ profile.contactPhone }}</a></li>
          <li v-if="profile.contactEmail" class="flex items-center gap-3"><Mail class="size-5 shrink-0 text-brand-800" aria-hidden="true" /><a :href="`mailto:${profile.contactEmail}`" class="font-semibold text-brand-800 underline underline-offset-4">{{ profile.contactEmail }}</a></li>
          <li v-if="!profile.address && !profile.contactPhone && !profile.contactEmail" class="text-muted">Pemilik belum menambahkan informasi kontak.</li>
        </ul>
      </section>

      <h2 class="mt-8 text-xl font-bold">Kontribusi lingkungan</h2>
      <div class="mt-3 grid gap-4 sm:grid-cols-3">
        <StatCard label="Jelantah disetor" :value="formatLiters(profile.totalLiters)" :hint="`${profile.completedDeposits} setoran selesai`" :icon="Droplets" />
        <StatCard label="Estimasi air terlindungi" :value="`${formatNumber(profile.estimatedWaterProtectedLiters)} L`" :icon="Leaf" />
        <StatCard label="Estimasi emisi CO₂ terhindar" :value="formatKg(profile.estimatedCo2AvoidedKg)" :icon="Leaf" />
      </div>
      <p class="mt-3 text-sm text-muted">Angka dampak adalah <strong class="text-ink">estimasi</strong> (faktor {{ formatNumber(profile.assumptions.waterLitersPerLiterOil) }} L air dan {{ formatNumber(profile.assumptions.co2KgPerLiter) }} kg CO₂ per liter), bukan hasil pengukuran. Anggota sejak {{ formatDate(profile.memberSince) }}; badge diverifikasi {{ formatDate(profile.badgeVerifiedAt) }}.</p>
    </article>
  </section>
</template>

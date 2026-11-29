<script setup>
import { onMounted, reactive, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { BadgeCheck, ExternalLink, RefreshCw, Share2 } from 'lucide-vue-next';
import AppAlert from '@/components/ui/AppAlert.vue';
import AppButton from '@/components/ui/AppButton.vue';
import AppInput from '@/components/ui/AppInput.vue';
import AppTextarea from '@/components/ui/AppTextarea.vue';
import CopyButton from '@/components/shared/CopyButton.vue';
import { useFormErrors } from '@/composables/useFormErrors';
import { api } from '@/services/api';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatLiters } from '@/utils/format';

const auth = useAuthStore();
const toast = useToastStore();
const errors = useFormErrors();

const profile = ref(null);
const badge = ref(null);
const loading = ref(true);
const loadError = ref('');
const saving = ref(false);
const form = reactive({ businessName: '', businessType: '', description: '', address: '', contactPhone: '', contactEmail: '' });

const publicUrl = (slug) => `${window.location.origin}/mitra/${slug}`;

function fill(p) {
  profile.value = p;
  Object.assign(form, {
    businessName: p.businessName ?? '',
    businessType: p.businessType ?? '',
    description: p.description ?? '',
    address: p.address ?? '',
    contactPhone: p.contactPhone ?? '',
    contactEmail: p.contactEmail ?? '',
  });
}

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    const [p, i] = await Promise.all([api.get('/umkm/profile'), api.get('/impact')]);
    fill(p.profile);
    badge.value = i.impact.badge;
  } catch (err) {
    loadError.value = err.message;
  } finally {
    loading.value = false;
  }
}
onMounted(load);

function validate() {
  errors.clear();
  if (form.businessName.trim().length < 2) errors.set('businessName', 'Nama usaha minimal 2 karakter');
  if (form.contactPhone.trim() && !/^\+?[0-9]{8,15}$/.test(form.contactPhone.trim())) errors.set('contactPhone', 'Nomor kontak tidak valid (8-15 digit)');
  if (form.contactEmail.trim() && !/^\S+@\S+\.\S+$/.test(form.contactEmail.trim())) errors.set('contactEmail', 'Format email tidak valid');
  if (form.description.length > 1000) errors.set('description', 'Deskripsi maksimal 1000 karakter');
  return !errors.hasErrors();
}

async function save() {
  if (!validate()) return;
  saving.value = true;
  try {
    // String kosong dikirim apa adanya: server menganggapnya "hapus isian".
    const data = await api.patch('/umkm/profile', {
      businessName: form.businessName.trim(),
      businessType: form.businessType.trim(),
      description: form.description.trim(),
      address: form.address.trim(),
      contactPhone: form.contactPhone.trim(),
      contactEmail: form.contactEmail.trim().toLowerCase(),
    });
    fill(data.profile);
    toast.push('Profil usaha disimpan.');
    auth.fetchMe().catch(() => {});
  } catch (err) {
    errors.fromApiError(err);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <h1 class="text-2xl font-extrabold sm:text-3xl">Profil usaha</h1>
    <p class="mt-1 text-muted">Lengkapi profil agar halaman publik Green Merchant Anda informatif.</p>

    <AppAlert v-if="loadError" tone="error" class="mt-6">
      <p>{{ loadError }}</p>
      <AppButton variant="secondary" class="mt-3" @click="load"><RefreshCw class="size-4" aria-hidden="true" /> Coba lagi</AppButton>
    </AppAlert>
    <div v-else-if="loading" class="card mt-6 h-72 animate-pulse motion-reduce:animate-none bg-line/60" aria-busy="true" aria-label="Memuat profil"></div>

    <template v-else-if="profile">
      <section aria-labelledby="status-badge" class="card mt-6 p-5">
        <h2 id="status-badge" class="font-bold">Halaman publik</h2>
        <div v-if="profile.badgeVerified" class="mt-2">
          <p class="flex items-center gap-2 font-semibold text-accent-900"><BadgeCheck class="size-6 text-accent-700" aria-hidden="true" /> Green Merchant Badge aktif</p>
          <p class="mt-1 text-sm text-muted">Siapa pun dengan tautan ini dapat melihat profil Anda:</p>
          <p class="mt-1 break-all text-sm font-semibold">{{ publicUrl(profile.slug) }}</p>
          <div class="mt-3 flex flex-wrap gap-2">
            <AppButton :to="`/mitra/${profile.slug}`" variant="secondary"><ExternalLink class="size-5" aria-hidden="true" /> Lihat halaman publik</AppButton>
            <CopyButton :text="publicUrl(profile.slug)" label="Salin tautan" />
          </div>
        </div>
        <p v-else class="mt-2 text-muted">
          Halaman publik terbuka setelah Anda mendapat Green Merchant Badge<span v-if="badge"> ({{ formatLiters(badge.progressLiters) }} dari {{ formatLiters(badge.requiredLiters) }} tercapai)</span>.
          Sampai saat itu, alamat dan kontak di bawah tidak ditampilkan ke publik.
        </p>
      </section>

      <form class="card mt-6 space-y-5 p-5 sm:p-6" novalidate @submit.prevent="save">
        <AppAlert v-if="errors.general.value" tone="error">{{ errors.general.value }}</AppAlert>
        <AppInput v-model="form.businessName" label="Nama usaha" :error="errors.fields.businessName" @update:model-value="errors.clear('businessName')" />
        <AppInput v-model="form.businessType" label="Jenis usaha" optional placeholder="Contoh: warung makan, kafe, katering" />
        <AppTextarea v-model="form.description" label="Deskripsi usaha" optional :rows="4" :maxlength="1000" hint="Ceritakan usaha Anda dan komitmen terhadap lingkungan." :error="errors.fields.description" @update:model-value="errors.clear('description')" />

        <fieldset class="space-y-5 rounded-xl border border-line p-4">
          <legend class="px-2 text-sm font-semibold">Informasi publik usaha</legend>
          <AppAlert tone="warning">Alamat dan kontak di bagian ini <strong>akan tampil publik</strong> di halaman mitra setelah badge aktif. Isi hanya yang ingin Anda bagikan. Email dan telepon akun login Anda tidak pernah ditampilkan.</AppAlert>
          <AppInput v-model="form.address" label="Alamat usaha" optional autocomplete="street-address" />
          <AppInput v-model="form.contactPhone" label="Telepon / WhatsApp usaha" optional type="tel" inputmode="tel" :error="errors.fields.contactPhone" @update:model-value="errors.clear('contactPhone')" />
          <AppInput v-model="form.contactEmail" label="Email usaha" optional type="email" inputmode="email" :error="errors.fields.contactEmail" @update:model-value="errors.clear('contactEmail')" />
        </fieldset>

        <AppButton type="submit" size="lg" block :loading="saving">Simpan profil</AppButton>
      </form>
    </template>
  </div>
</template>

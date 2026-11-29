<script setup>
import { reactive, ref } from 'vue';
import AppAlert from '@/components/ui/AppAlert.vue';
import AppButton from '@/components/ui/AppButton.vue';
import AppInput from '@/components/ui/AppInput.vue';
import RadioCard from '@/components/shared/RadioCard.vue';
import { useFormErrors } from '@/composables/useFormErrors';
import { api } from '@/services/api';
import { useToastStore } from '@/stores/toast';

const toast = useToastStore();
const errors = useFormErrors();
const saving = ref(false);
const created = ref(null);
const form = reactive({ role: 'courier', name: '', email: '', phone: '', password: '' });

function validate() {
  errors.clear();
  if (form.name.trim().length < 2) errors.set('name', 'Nama minimal 2 karakter');
  if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errors.set('email', 'Format email tidak valid');
  if (form.phone.trim() && !/^\+?[0-9]{8,15}$/.test(form.phone.trim())) errors.set('phone', 'Nomor telepon tidak valid (8-15 digit)');
  if (form.password.length < 8) errors.set('password', 'Password minimal 8 karakter');
  else if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) errors.set('password', 'Password harus mengandung huruf dan angka');
  return !errors.hasErrors();
}

async function submit() {
  if (!validate()) return;
  saving.value = true;
  created.value = null;
  try {
    const body = { role: form.role, name: form.name.trim(), email: form.email.trim().toLowerCase(), password: form.password };
    if (form.phone.trim()) body.phone = form.phone.trim();
    const data = await api.post('/users/staff', body);
    created.value = data.user;
    toast.push(`Akun ${data.user.role === 'courier' ? 'kurir' : 'admin'} dibuat.`);
    Object.assign(form, { name: '', email: '', phone: '', password: '' });
  } catch (err) {
    errors.fromApiError(err);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-xl">
    <h1 class="text-2xl font-extrabold sm:text-3xl">Akun staf</h1>
    <p class="mt-1 text-muted">Buat akun kurir atau admin. Staf tidak bisa mendaftar sendiri.</p>

    <AppAlert v-if="created" tone="success" title="Akun berhasil dibuat" class="mt-6">
      {{ created.name }} ({{ created.email }}) sebagai {{ created.role === 'courier' ? 'kurir' : 'admin' }}. Sampaikan password awal melalui saluran yang aman.
    </AppAlert>

    <form class="card mt-6 space-y-5 p-5 sm:p-6" novalidate @submit.prevent="submit">
      <AppAlert v-if="errors.general.value" tone="error">{{ errors.general.value }}</AppAlert>
      <fieldset>
        <legend class="mb-2 text-sm font-semibold">Peran</legend>
        <div class="grid gap-3 sm:grid-cols-2">
          <RadioCard v-model="form.role" name="role" value="courier" label="Kurir" desc="Mengambil dan memvalidasi setoran" />
          <RadioCard v-model="form.role" name="role" value="admin" label="Admin" desc="Akses penuh ke pengelolaan" />
        </div>
      </fieldset>
      <AppAlert v-if="form.role === 'admin'" tone="warning">Admin memiliki akses penuh, termasuk harga, penarikan, dan akun staf. Buat hanya untuk orang yang dipercaya.</AppAlert>
      <AppInput v-model="form.name" label="Nama lengkap" autocomplete="off" :error="errors.fields.name" @update:model-value="errors.clear('name')" />
      <AppInput v-model="form.email" label="Email" type="email" autocomplete="off" inputmode="email" :error="errors.fields.email" @update:model-value="errors.clear('email')" />
      <AppInput v-model="form.phone" label="Nomor telepon" optional type="tel" inputmode="tel" :error="errors.fields.phone" @update:model-value="errors.clear('phone')" />
      <AppInput v-model="form.password" label="Password awal" type="password" autocomplete="new-password" hint="Minimal 8 karakter, mengandung huruf dan angka." :error="errors.fields.password" @update:model-value="errors.clear('password')" />
      <AppButton type="submit" size="lg" block :loading="saving">Buat akun</AppButton>
    </form>
  </div>
</template>

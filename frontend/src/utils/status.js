import { Ban, CircleCheck, CircleX, Clock, Truck } from 'lucide-vue-next';

// Status SELALU ditampilkan dengan ikon + teks (bukan warna saja).
export const DEPOSIT_STATUS = {
  pending: { label: 'Menunggu kurir', tone: 'warning', icon: Clock },
  scheduled: { label: 'Dijadwalkan', tone: 'info', icon: Truck },
  completed: { label: 'Selesai', tone: 'success', icon: CircleCheck },
  rejected: { label: 'Ditolak', tone: 'danger', icon: CircleX },
  cancelled: { label: 'Dibatalkan', tone: 'neutral', icon: Ban },
};

export const WITHDRAWAL_STATUS = {
  pending: { label: 'Menunggu diproses', tone: 'warning', icon: Clock },
  paid: { label: 'Sudah dicairkan', tone: 'success', icon: CircleCheck },
  rejected: { label: 'Ditolak, saldo dikembalikan', tone: 'danger', icon: CircleX },
};

export const VOUCHER_STATUS = {
  active: { label: 'Aktif', tone: 'success', icon: CircleCheck },
  used: { label: 'Terpakai', tone: 'neutral', icon: Ban },
  expired: { label: 'Kedaluwarsa', tone: 'neutral', icon: Clock },
};

export const TX_TYPE_LABEL = {
  deposit_reward: 'Hadiah setoran',
  withdrawal: 'Tarik dana',
  withdrawal_refund: 'Pengembalian tarik dana',
  reward_redeem: 'Tukar reward',
  adjustment: 'Penyesuaian',
};

export const STATUS_MAPS = { deposit: DEPOSIT_STATUS, withdrawal: WITHDRAWAL_STATUS, voucher: VOUCHER_STATUS };

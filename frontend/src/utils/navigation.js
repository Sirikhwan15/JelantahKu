import { BanknoteArrowDown, ClipboardList, Droplets, Gift, House, LayoutGrid, Receipt, Store, Ticket, Truck, Wallet } from 'lucide-vue-next';

// Menu per role. Item hanya boleh menunjuk rute yang SUDAH ada.
// bottom:false = tidak tampil di navigasi bawah ponsel (maks. 5 item); sidebar:false = tidak tampil di sidebar desktop.
const CUSTOMER = [
  { to: '/customer', label: 'Beranda', icon: House, exact: true },
  { to: '/customer/setoran', label: 'Setoran', icon: Droplets },
  { to: '/customer/dompet', label: 'Dompet', icon: Wallet },
  { to: '/customer/reward', label: 'Reward', icon: Gift },
];
const UMKM_EXTRA = { to: '/customer/usaha', label: 'Usaha', icon: Store };

const COURIER = [
  { to: '/courier', label: 'Beranda', icon: House, exact: true },
  { to: '/courier/tugas', label: 'Tugas', icon: Truck },
];

const ADMIN = [
  { to: '/admin', label: 'Beranda', icon: House, exact: true },
  { to: '/admin/transaksi', label: 'Transaksi', icon: ClipboardList },
  { to: '/admin/penarikan', label: 'Penarikan', icon: BanknoteArrowDown },
  { to: '/admin/voucher', label: 'Voucher', icon: Ticket },
  // Ponsel: satu tab "Kelola" yang menuju hub; desktop: langsung ke tiap halaman kelola.
  { to: '/admin/kelola', label: 'Kelola', icon: LayoutGrid, sidebar: false },
  { to: '/admin/kelola/pengaturan', label: 'Pengaturan', icon: Receipt, bottom: false },
  { to: '/admin/kelola/titik', label: 'Titik pengumpulan', icon: Store, bottom: false },
  { to: '/admin/kelola/reward', label: 'Reward', icon: Gift, bottom: false },
  { to: '/admin/kelola/staf', label: 'Akun staf', icon: Truck, bottom: false },
];

export function navForRole(role) {
  if (role === 'household') return CUSTOMER;
  if (role === 'umkm') return [...CUSTOMER, UMKM_EXTRA];
  if (role === 'courier') return COURIER;
  if (role === 'admin') return ADMIN;
  return [];
}

export const sidebarItems = (items) => items.filter((i) => i.sidebar !== false);
export const bottomItems = (items) => items.filter((i) => i.bottom !== false).slice(0, 5);

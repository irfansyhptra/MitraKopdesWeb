'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { useAsync } from '@/components/staff/useAsync';
import { StaffError, StaffSkeleton } from '@/components/staff/Section';
import { formatRupiah, orderNumber } from '@shared/format';
import type { CourierDelivery } from '@shared/api';
import { Bike, LocateFixed, MapPin, Package, ReceiptText, Store, UserIcon } from '@shared/design/icons';

const DONE = new Set(['COURIER_DELIVERED', 'CUSTOMER_CONFIRMED', 'COMPLETED']);

export default function CourierDashboardPage() {
  const available = useAsync(() => api.getAvailableCourierDeliveries());
  const mine = useAsync(() => api.getCourierDeliveries());
  const history = useAsync(() => api.getCourierDeliveryHistory());
  const [tab, setTab] = useState<'available' | 'mine' | 'history'>('available');
  const reload = () => { available.reload(); mine.reload(); history.reload(); };
  const loading = tab === 'available' ? available.loading : tab === 'mine' ? mine.loading : history.loading;
  const error = tab === 'available' ? available.error : tab === 'mine' ? mine.error : history.error;
  const retry = tab === 'available' ? available.reload : tab === 'mine' ? mine.reload : history.reload;
  const rows = tab === 'available' ? available.data ?? [] : tab === 'mine' ? mine.data ?? [] : history.data?.deliveries ?? [];

  return <>
    <div className="staff-page-head seller-page-heading"><div><h1>Tugas Pengantaran</h1><p>Ambil permintaan UMKM dan antarkan melalui kurir KOPDES</p></div><button className="staff-btn staff-btn--ghost" onClick={reload}>Perbarui</button></div>
    <section className="staff-surface courier-metrics"><div><span>Butuh Kurir</span><strong>{available.data?.length ?? '—'}</strong></div><div><span>Tugas Saya</span><strong>{mine.data?.length ?? '—'}</strong></div><div><span>Selesai</span><strong>{history.data?.meta.total ?? '—'}</strong></div></section>
    <div className="staff-segments" role="tablist" aria-label="Tugas pengantaran"><button role="tab" aria-selected={tab === 'available'} onClick={() => setTab('available')}>Tersedia</button><button role="tab" aria-selected={tab === 'mine'} onClick={() => setTab('mine')}>Tugas Saya</button><button role="tab" aria-selected={tab === 'history'} onClick={() => setTab('history')}>Riwayat</button></div>
    {loading && <div className="staff-stack"><StaffSkeleton height={260} /><StaffSkeleton height={260} /></div>}
    {!loading && error && <StaffError message={error} onRetry={retry} />}
    {!loading && !error && !rows.length && <div className="staff-surface staff-empty"><Package size={28} /><p>{tab === 'available' ? 'Belum ada UMKM yang membutuhkan pengantaran.' : tab === 'history' ? 'Belum ada riwayat pengantaran.' : 'Anda belum mengambil tugas pengantaran.'}</p></div>}
    <div className="seller-order-grid">{rows.map((delivery) => <DeliveryCard delivery={delivery} available={tab === 'available'} onChanged={reload} key={delivery.id} />)}</div>
  </>;
}

function DeliveryCard({ delivery, available, onChanged }: { delivery: CourierDelivery; available: boolean; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const action = available
    ? { label: 'Ambil Tugas', run: () => api.claimCourierDelivery(delivery.id) }
    : delivery.status === 'ASSIGNED'
      ? { label: 'Terima Tugas', run: () => api.acceptCourierDelivery(delivery.id) }
      : delivery.status === 'ACCEPTED'
        ? { label: 'Barang Sudah Diambil', run: () => api.pickUpCourierDelivery(delivery.id) }
        : ['PICKED_UP', 'IN_TRANSIT'].includes(delivery.status)
          ? { label: 'Barang Sudah Diantar', run: () => api.markCourierDelivered(delivery.id) }
          : null;

  async function update() {
    if (!action || busy) return;
    setBusy(true);
    try { await action.run(); onChanged(); }
    catch (error) { window.alert((error as Error).message); }
    finally { setBusy(false); }
  }

  function sendLocation() {
    if (!navigator.geolocation) { window.alert('Browser ini tidak mendukung lokasi.'); return; }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try { await api.updateCourierLocation(delivery.id, coords.latitude, coords.longitude); window.alert('Lokasi terbaru sudah dikirim.'); }
        catch (error) { window.alert((error as Error).message); }
        finally { setBusy(false); }
      },
      (error) => { window.alert(error.message); setBusy(false); },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  return <article className="staff-surface seller-order-card">
    <header><div><strong>{orderNumber(delivery.order)}</strong><time>{new Date(delivery.createdAt).toLocaleString('id-ID')}</time></div><span className="staff-chip">{available ? 'BUTUH PENGANTARAN' : delivery.status.replaceAll('_', ' ')}</span></header>
    <div className="seller-order-card__meta"><p><UserIcon size={15} />{delivery.customer.name}</p><p><MapPin size={15} />{delivery.destination.street}, {delivery.destination.city}</p></div>
    <div className="seller-order-items">
      {delivery.pickups.map((pickup) => <div key={`${pickup.kind}-${pickup.id}`}><span><Store size={15} />Ambil di {pickup.name}</span><small>{pickup.address}</small></div>)}
      {delivery.items.map((item, index) => <div key={`${item.name}-${index}`}><span><Package size={15} />{item.name} ×{item.quantity}</span></div>)}
    </div>
    <div className="seller-order-total"><span><ReceiptText size={14} /> Total pesanan</span><strong>{formatRupiah(delivery.order.totalAmount)}</strong></div>
    {delivery.order.codAmount > 0 && <p className="staff-muted"><strong>COD yang harus ditagih: {formatRupiah(delivery.order.codAmount)}</strong></p>}
    <div className="staff-actions">
      {delivery.customer.phone && <a className="staff-btn staff-btn--ghost" href={`tel:${delivery.customer.phone}`}><Bike size={16} />Hubungi Pembeli</a>}
      {!available && !DONE.has(delivery.status) && <button className="staff-btn staff-btn--ghost" type="button" disabled={busy} onClick={sendLocation}><LocateFixed size={16} />Kirim Lokasi</button>}
      {action && <button className="staff-btn" type="button" disabled={busy} onClick={() => void update()}>{busy ? 'Memproses…' : action.label}</button>}
    </div>
  </article>;
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useLoad } from './useLoad';
import type { DayBoard, VisitView } from './types';
import { useSocket } from '../../hooks/useSocket';
import { useAuthenticatedRequest } from '../../api/useAuthenticatedRequest';
import { InlineState } from '../../components/ui/InlineState';
import { SButton } from '../../components/ui/SButton';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { DocumentList } from './DocumentList';

function PatientPanel({ bookingId }: { bookingId: string }) {
  const { t } = useTranslation();
  const { data, loading, error } = useLoad<VisitView>(`/doctor/consultations/${encodeURIComponent(bookingId)}`);
  if (loading) return <InlineState type="loading" title={t('common.loading')} />;
  if (error || !data) return <InlineState type="error" title={t('common.error')} message={t('common.requestFailed')} />;
  return <aside className="workspace-card"><h2>{data.patient?.fullName || t('doctor.patient')}</h2>
    <p>{t('doctor.visitType')}: {data.booking.type}</p><StatusBadge status={data.booking.status} />
    <DocumentList documents={data.documents} />
    {['IN_PROGRESS', 'DONE'].includes(data.booking.status) && <Link to={`/doctor/consultations/${bookingId}`}>{t('doctor.openConsultation')}</Link>}
  </aside>;
}

export default function DoctorBoard() {
  const { t, i18n } = useTranslation();
  const [date, setDate] = useState('');
  const { data, loading, error, reload } = useLoad<DayBoard>(`/doctor/day${date ? `?date=${date}` : ''}`);
  const request = useAuthenticatedRequest();
  const socket = useSocket();
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const resourceId = data?.resource.id;
  useEffect(() => {
    if (!resourceId) return;
    const join = () => { socket.emit('join-queue', { resourceId }); void reload(); };
    const update = (snapshot: { resource?: { id: string } }) => { if (snapshot.resource?.id === resourceId) void reload(); };
    const denied = () => setFailed(true);
    socket.on('connect', join); socket.on('queue-updated', update); socket.on('exception', denied);
    if (socket.connected) socket.emit('join-queue', { resourceId });
    return () => { socket.off('connect', join); socket.off('queue-updated', update); socket.off('exception', denied); };
  }, [socket, resourceId, reload]);
  const action = async (id: string, operation: 'call' | 'start') => {
    setBusy(true); setFailed(false);
    try { await request(`/queue/${encodeURIComponent(id)}/${operation}`, { method: 'POST' }); await reload(); }
    catch { setFailed(true); } finally { setBusy(false); }
  };
  if (loading && !data) return <InlineState type="loading" title={t('common.loading')} />;
  if (error || !data) return <InlineState type="error" title={t('common.error')} message={t('doctor.resourceRequired')} action={{ label: t('common.retry'), onClick: () => void reload() }} />;
  const time = (value: string) => new Date(value).toLocaleTimeString(i18n.language, { timeZone: data.timezone, hour: '2-digit', minute: '2-digit' });
  const rows = [
    ...data.slots.map((slot) => ({ slot, booking: data.bookings.find((booking) => booking.slotId === slot.id && !['CANCELLED', 'REJECTED'].includes(booking.status)) })),
    ...data.bookings.filter((booking) => !booking.slotId).map((booking) => ({ slot: null, booking })),
  ];
  return <section>
    <div className="workspace-heading"><div><h1>{t('doctor.board')}</h1><p>{data.resource.name} · {data.timezone}</p></div>
      <label>{t('doctor.date')} <input type="date" value={date || data.date} onChange={(event) => { setDate(event.target.value); setSelected(null); }} /></label>
      <SButton variant="secondary" onClick={() => void reload()}>{t('common.refresh')}</SButton>
    </div>
    <p>{t('doctor.schedule')}: {data.schedule.length ? data.schedule.map((entry) => `${entry.startTime}–${entry.endTime}`).join(' · ') : t('doctor.noSchedule')}</p>
    {failed && <p role="alert">{t('common.actionFailed')}</p>}
    {!rows.length ? <InlineState type="empty" title={t('doctor.noAppointments')} message="" /> : <div className="workspace-table-wrap"><table className="workspace-table"><thead><tr>
      <th>{t('doctor.time')}</th><th>{t('doctor.patient')}</th><th>{t('doctor.status')}</th><th>{t('doctor.actions')}</th>
    </tr></thead><tbody>{rows.map(({ slot, booking }) => {
      const entry = data.queue.find((queue) => queue.bookingId === booking?.id);
      return <tr key={slot?.id || booking!.id}><td>{slot ? time(slot.startAt) : t('doctor.walkIn')}</td>
        <td>{booking ? <SButton variant="ghost" onClick={() => setSelected(booking.id)}>{booking.patient?.fullName || t('doctor.patient')}</SButton> : '—'}</td>
        <td><StatusBadge status={entry?.status || booking?.status || slot?.status || 'AVAILABLE'} /></td>
        <td><div className="workspace-actions">
          {entry?.status === 'WAITING' && <SButton disabled={busy} onClick={() => void action(entry.id, 'call')}>{t('doctor.call')}</SButton>}
          {entry?.status === 'CALLED' && <SButton disabled={busy} onClick={() => void action(entry.id, 'start')}>{t('doctor.start')}</SButton>}
          {booking && ['IN_PROGRESS', 'DONE'].includes(booking.status) && <Link to={`/doctor/consultations/${booking.id}`}>{t('doctor.openConsultation')}</Link>}
        </div></td></tr>;
    })}</tbody></table></div>}
    {selected && <PatientPanel key={selected} bookingId={selected} />}
  </section>;
}

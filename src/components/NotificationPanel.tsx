import { Bell, CheckCheck, TrendingUp, FileText, MessageSquare } from 'lucide-react';
import type { NotificationItem } from '../types/raport';

interface NotificationPanelProps {
  notifications: NotificationItem[];
  onMarkRead: (id: string) => Promise<void>;
  onSelectNotification: (item: NotificationItem) => void;
}

export function NotificationPanel({
  notifications,
  onMarkRead,
  onSelectNotification,
}: NotificationPanelProps) {
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Bell className="w-4 h-4 text-violet-700" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Notifikasi Nilai & Pembaruan Raport
          </h2>
        </div>
        <span className="text-xs font-medium text-slate-500 tabular-nums">
          {unreadCount > 0 ? `${unreadCount} belum dibaca` : 'Semua telah dibaca'}
        </span>
      </div>

      {notifications.length === 0 ? (
        <div className="p-10 text-center">
          <p className="text-sm text-slate-500">
            Belum ada notifikasi. Pembaruan nilai berkala, penerbitan raport, dan refleksi orang tua akan muncul otomatis di sini.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {notifications.map((item) => {
            const Icon =
              item.type === 'assessment_new'
                ? TrendingUp
                : item.type === 'report_published'
                  ? FileText
                  : MessageSquare;

            const typeLabel =
              item.type === 'assessment_new'
                ? 'Nilai Terbaru'
                : item.type === 'report_published'
                  ? 'Raport Terbit'
                  : 'Refleksi Wali';

            return (
              <div
                key={item.id}
                className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                  item.isRead ? 'bg-white' : 'bg-violet-50/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectNotification(item)}
                  className="flex items-start gap-3.5 text-left flex-1 group"
                >
                  <div
                    className={`mt-0.5 p-2 rounded-lg shrink-0 ${
                      item.isRead ? 'bg-slate-100 text-slate-600' : 'bg-violet-100 text-violet-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className={item.isRead ? 'text-slate-600' : 'font-semibold text-violet-800'}>
                        {typeLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.studentName}</span>
                      {!item.isRead && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-violet-700">Baru</span>
                        </>
                      )}
                    </div>
                    <p className="font-display text-sm font-semibold text-slate-900 group-hover:text-violet-700 transition-colors mt-0.5">
                      {item.title}
                    </p>
                    <p className="text-sm text-slate-600 mt-0.5">{item.message}</p>
                  </div>
                </button>

                {!item.isRead && (
                  <button
                    type="button"
                    onClick={() => onMarkRead(item.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Tandai Dibaca
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

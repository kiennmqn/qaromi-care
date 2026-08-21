import { useEffect, useMemo, useState } from 'react';
import { exportXlsx } from '../publicExcel';

interface LogItem {
    id: number;
    userId: number;
    userName: string;
    module: string;
    actionDetails: string;
    createdAt: string;
}

interface LogsResponse {
    success: boolean;
    message?: string;
    logs: LogItem[];
}

function formatDateTime(value: string) {
    if (!value) return '-';
    const [date, time = ''] = value.split(' ');
    const [year, month, day] = date.split('-');
    return `${day}/${month}/${year} ${time}`;
}

export default function LogsPage() {
    const [logs, setLogs] = useState<LogItem[]>([]);
    const [moduleFilter, setModuleFilter] = useState('');
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [excelBusy, setExcelBusy] = useState(false);
    const [error, setError] = useState('');

    const modules = useMemo(
        () => Array.from(new Set(logs.map(log => log.module).filter(Boolean))).sort(),
        [logs]
    );

    const visibleLogs = useMemo(() => {
        const keyword = search.trim().toLocaleLowerCase('vi');
        return logs.filter(log => {
            if (moduleFilter && log.module !== moduleFilter) return false;
            if (!keyword) return true;
            return `${log.userName} ${log.module} ${log.actionDetails}`.toLocaleLowerCase('vi').includes(keyword);
        });
    }, [logs, moduleFilter, search]);

    useEffect(() => {
        loadLogs();
    }, []);

    async function loadLogs() {
        setLoading(true);
        setError('');

        try {
            const response = await fetch('/api/logs', { credentials: 'include' });
            const result: LogsResponse = await response.json();
            if (!response.ok || !result.success) throw new Error(result.message || 'Không thể tải Lịch sử Hệ thống');
            setLogs(result.logs || []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể tải Lịch sử Hệ thống');
        } finally {
            setLoading(false);
        }
    }


    async function exportExcel() {
        if (!visibleLogs.length) return;

        setExcelBusy(true);
        setError('');

        try {
            await exportXlsx(`Lich_su_he_thong_${new Date().toISOString().slice(0, 10)}.xlsx`, [{
                name: 'System Logs',
                title: 'QAROMI CARE - NHẬT KÝ HOẠT ĐỘNG HỆ THỐNG',
                headers: ['STT', 'Thời gian', 'Người thực hiện', 'Phân hệ', 'Chi tiết hành động'],
                widths: [8, 22, 26, 18, 70],
                rows: visibleLogs.map((log, index) => [
                    index + 1,
                    formatDateTime(log.createdAt),
                    log.userName,
                    log.module,
                    log.actionDetails
                ])
            }]);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể xuất Excel');
        } finally {
            setExcelBusy(false);
        }
    }

    return (
        <div className="system-page">
            <div className="system-page-heading">
                <div>
                    <h1><i className="fa-solid fa-clock-rotate-left"></i> Nhật ký Hoạt động</h1>
                    <p>500 hành động gần nhất được ghi nhận trong hệ thống</p>
                </div>

                <div className="system-heading-actions">
                    <button className="system-excel-btn" onClick={exportExcel} disabled={excelBusy || !visibleLogs.length}>
                        <i className={excelBusy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-file-excel'}></i> Xuất Excel .xlsx
                    </button>
                    <button className="system-secondary-btn refresh" onClick={loadLogs}>
                        <i className="fa-solid fa-rotate-right"></i> Làm mới
                    </button>
                </div>
            </div>

            {error && <div className="system-error"><i className="fa-solid fa-triangle-exclamation"></i>{error}</div>}

            <section className="system-filter-panel logs-filter">
                <div className="system-form-field">
                    <label>Phân hệ</label>
                    <select value={moduleFilter} onChange={e => setModuleFilter(e.target.value)}>
                        <option value="">-- Tất cả phân hệ --</option>
                        {modules.map(module => <option key={module} value={module}>{module}</option>)}
                    </select>
                </div>

                <div className="system-form-field system-search-field">
                    <label>Tìm trong nhật ký</label>
                    <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Người thực hiện hoặc nội dung hành động..." />
                </div>
            </section>

            <div className="system-result-count">Hiển thị: <strong>{visibleLogs.length}</strong> / {logs.length} bản ghi</div>

            {loading ? (
                <div className="page-loading"><i className="fa-solid fa-spinner fa-spin"></i> Đang tải nhật ký...</div>
            ) : (
                <>
                    <div className="system-desktop-table">
                        <table className="system-table logs-table">
                            <thead>
                                <tr>
                                    <th>Thời gian</th>
                                    <th className="left">Người thực hiện</th>
                                    <th>Phân hệ</th>
                                    <th className="left">Chi tiết hành động (Vết lưu tĩnh)</th>
                                </tr>
                            </thead>
                            <tbody>
                                {visibleLogs.map(log => (
                                    <tr key={log.id}>
                                        <td className="date-cell">{formatDateTime(log.createdAt)}</td>
                                        <td className="left strong user-cell">{log.userName}</td>
                                        <td><span className="system-module-badge">{log.module}</span></td>
                                        <td className="left log-details">{log.actionDetails}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="system-mobile-list">
                        {visibleLogs.map(log => (
                            <article className="system-mobile-card log-mobile-card" key={log.id}>
                                <div className="system-mobile-card-title">
                                    <strong>{log.userName}</strong>
                                    <span className="system-module-badge">{log.module}</span>
                                </div>

                                <div className="system-log-time"><i className="fa-regular fa-clock"></i>{formatDateTime(log.createdAt)}</div>
                                <div className="system-log-details-mobile">{log.actionDetails}</div>
                            </article>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
}

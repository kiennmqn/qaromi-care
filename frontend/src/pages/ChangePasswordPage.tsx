import { FormEvent, useState } from 'react';

export default function ChangePasswordPage() {
    const [oldPassword, setOldPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');

    const [showOld, setShowOld] = useState(false);
    const [showNew, setShowNew] = useState(false);

    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    async function submit(event: FormEvent) {
        event.preventDefault();
        setError('');
        setSuccess('');

        if (newPassword.length < 6) {
            setError('Mật khẩu mới phải có ít nhất 6 ký tự');
            return;
        }

        if (newPassword !== confirmPassword) {
            setError('Xác nhận mật khẩu mới không khớp');
            return;
        }

        setSaving(true);

        try {
            const response = await fetch('/api/account/change-password', {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ oldPassword, newPassword })
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(result.message || 'Không thể đổi mật khẩu');
            }

            setOldPassword('');
            setNewPassword('');
            setConfirmPassword('');
            setSuccess('Đổi mật khẩu thành công!');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể đổi mật khẩu');
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="system-page">
            <div className="system-page-heading">
                <div>
                    <h1><i className="fa-solid fa-key"></i> Đổi mật khẩu</h1>
                    <p>Cập nhật mật khẩu cho tài khoản đang đăng nhập</p>
                </div>
            </div>

            <div className="password-page-grid">
                <form className="password-change-card" onSubmit={submit}>
                    <div className="password-card-icon">
                        <i className="fa-solid fa-shield-halved"></i>
                    </div>

                    <h2>Bảo mật tài khoản</h2>
                    <p className="password-card-intro">Nhập mật khẩu hiện tại và mật khẩu mới để xác nhận thay đổi.</p>

                    {success && <div className="system-success"><i className="fa-solid fa-circle-check"></i>{success}</div>}
                    {error && <div className="system-error"><i className="fa-solid fa-triangle-exclamation"></i>{error}</div>}

                    <PasswordField
                        label="Mật khẩu hiện tại"
                        value={oldPassword}
                        onChange={setOldPassword}
                        visible={showOld}
                        onToggle={() => setShowOld(value => !value)}
                        autoComplete="current-password"
                    />

                    <PasswordField
                        label="Mật khẩu mới"
                        value={newPassword}
                        onChange={setNewPassword}
                        visible={showNew}
                        onToggle={() => setShowNew(value => !value)}
                        autoComplete="new-password"
                    />

                    <div className="system-form-field">
                        <label>Xác nhận mật khẩu mới</label>
                        <div className="password-input-wrap">
                            <i className="fa-solid fa-lock"></i>
                            <input
                                type={showNew ? 'text' : 'password'}
                                value={confirmPassword}
                                onChange={event => setConfirmPassword(event.target.value)}
                                autoComplete="new-password"
                                minLength={6}
                                required
                            />
                        </div>
                    </div>

                    <button className="system-primary-btn password-submit" disabled={saving}>
                        {saving
                            ? <><i className="fa-solid fa-spinner fa-spin"></i> Đang cập nhật...</>
                            : <><i className="fa-solid fa-key"></i> ĐỔI MẬT KHẨU</>}
                    </button>
                </form>

                <aside className="password-help-card">
                    <h3><i className="fa-solid fa-circle-info"></i> Lưu ý</h3>
                    <div><i className="fa-solid fa-check"></i><span>Mật khẩu mới phải có ít nhất 6 ký tự.</span></div>
                    <div><i className="fa-solid fa-check"></i><span>Hệ thống sẽ yêu cầu đúng mật khẩu hiện tại trước khi thay đổi.</span></div>
                    <div><i className="fa-solid fa-check"></i><span>Không chia sẻ mật khẩu tài khoản cho người khác.</span></div>
                </aside>
            </div>
        </div>
    );
}

function PasswordField({
    label,
    value,
    onChange,
    visible,
    onToggle,
    autoComplete
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    visible: boolean;
    onToggle: () => void;
    autoComplete: string;
}) {
    return (
        <div className="system-form-field">
            <label>{label}</label>
            <div className="password-input-wrap">
                <i className="fa-solid fa-lock"></i>
                <input
                    type={visible ? 'text' : 'password'}
                    value={value}
                    onChange={event => onChange(event.target.value)}
                    autoComplete={autoComplete}
                    minLength={label === 'Mật khẩu mới' ? 6 : undefined}
                    required
                />
                <button type="button" onClick={onToggle} title={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
                    <i className={visible ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye'}></i>
                </button>
            </div>
        </div>
    );
}

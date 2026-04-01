import React, { useState } from 'react';
import { Bell } from 'lucide-react';
import { useNotifications } from './NotificationProvider';
import NotificationPanel from './NotificationPanel';
import '../../styles/notifications.css';

const NotificationButton = () => {
    const { noLeidas } = useNotifications();
    const [mostrarPanel, setMostrarPanel] = useState(false);

    return (
        <>
            <button 
                className="notification-floating-btn"
                onClick={() => setMostrarPanel(!mostrarPanel)}
                title={`${noLeidas} notificaciones no leídas`}
            >
                <Bell size={24} />
                {noLeidas > 0 && (
                    <span className="notification-floating-badge pulse">
                        {noLeidas > 99 ? '99+' : noLeidas}
                    </span>
                )}
            </button>

            {mostrarPanel && (
                <NotificationPanel onClose={() => setMostrarPanel(false)} />
            )}
        </>
    );
};

export default NotificationButton;
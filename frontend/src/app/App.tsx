import { RouterProvider } from 'react-router';
import { AuthProvider } from '../auth/AuthContext';
import { SocketProvider } from '../hooks/SocketProvider';
import { NotificationProvider } from '../notifications/NotificationProvider';
import { router } from './routes';

export default function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <NotificationProvider>
          <RouterProvider router={router} />
        </NotificationProvider>
      </SocketProvider>
    </AuthProvider>
  );
}

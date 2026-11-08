import { RouterProvider } from 'react-router';
import { AuthProvider } from '../auth/AuthContext';
import { SocketProvider } from '../hooks/SocketProvider';
import { router } from './routes';

export default function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <RouterProvider router={router} />
      </SocketProvider>
    </AuthProvider>
  );
}

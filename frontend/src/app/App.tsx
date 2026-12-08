import { RouterProvider } from "react-router";
import { AuthProvider } from "../auth/AuthContext";
import { SocketProvider } from "../hooks/SocketProvider";
import { NotificationProvider } from "../notifications/NotificationProvider";
import { router } from "./routes";
import { CircleProvider } from "../circle/CircleProvider";

export default function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <NotificationProvider>
          <CircleProvider>
            <RouterProvider router={router} />
          </CircleProvider>
        </NotificationProvider>
      </SocketProvider>
    </AuthProvider>
  );
}


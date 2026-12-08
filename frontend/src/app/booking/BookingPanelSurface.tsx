import { usePatientTranslation } from "../../i18n/patient";
import type { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";

interface BookingPanelSurfaceProps {
  narrow: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  direction: "ltr" | "rtl";
  children: ReactNode;
}

export default function BookingPanelSurface({
  narrow,
  open,
  onOpenChange,
  direction,
  children,
}: BookingPanelSurfaceProps) {
  const { text } = usePatientTranslation();

  if (!narrow) return children;
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger className="booking-primary booking-drawer-trigger">
        {text("View your booking")}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="booking-drawer-overlay" />
        <Dialog.Content
          className="doctor-theme patient-appointments booking-workspace booking-drawer"
          dir={direction}
          aria-describedby={undefined}
        >
          <Dialog.Title className="shell-sr-only">
            {text("Your booking")}
          </Dialog.Title>
          <Dialog.Close
            className="booking-drawer-close"
            aria-label={text("Close booking panel")}
          >
            ×
          </Dialog.Close>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}


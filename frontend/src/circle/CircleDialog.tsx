import { useRef, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useTranslation } from "react-i18next";
import closeIcon from "../assets/circle/close.svg";
import profileCloseIcon from "../assets/circle/profile-close.svg";

export function CircleDialog({
  open,
  onClose,
  title,
  children,
  profile = false,
  busy = false,
  restoreFocusTo,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  profile?: boolean;
  busy?: boolean;
  restoreFocusTo?: HTMLElement | null;
}) {
  const { t, i18n } = useTranslation("circle");
  const wasOpen = useRef(false);
  const returnTo = useRef<HTMLElement | null>(null);
  if (open && !wasOpen.current)
    returnTo.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
  wasOpen.current = open;
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        if (!value && !busy) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="circle-dialog-overlay" />
        <Dialog.Content
          className={`doctor-theme circle-theme circle-dialog${profile ? " circle-profile-dialog" : ""}`}
          dir={i18n.dir()}
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            const target = restoreFocusTo ?? returnTo.current;
            if (target?.isConnected) {
              event.preventDefault();
              target.focus();
            }
          }}
        >
          <header className="circle-dialog-heading">
            <Dialog.Title>{title}</Dialog.Title>
            <button
              type="button"
              className="circle-close"
              disabled={busy}
              onClick={onClose}
              aria-label={t("close")}
            >
              <img
                src={profile ? profileCloseIcon : closeIcon}
                width="20"
                height="20"
                alt=""
              />
            </button>
          </header>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}


import { useId, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import { usePatientTranslation } from "../../i18n/patient";
import searchIcon from "../../assets/find-care/search.svg";
import closeIcon from "../../assets/find-care/search-menu-close.svg";
import type { CareResource } from "./search-types";

interface CareSearchProps {
  value: string;
  resources: readonly CareResource[];
  onChange: (value: string) => void;
  onSearch: (value: string) => void;
}

export default function CareSearch({
  value,
  resources,
  onChange,
  onSearch,
}: CareSearchProps) {
  const { text, locale } = usePatientTranslation();
  const [open, setOpen] = useState(false);
  const inputId = useId();
  const panelId = useId();
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const focusOptionsOnOpen = useRef(false);
  const restoreFocus = useRef(false);
  const byName = new Map<string, CareResource | null>();
  for (const resource of resources) {
    const name = resource.name.trim();
    if (name) byName.set(name, byName.has(name) ? null : resource);
  }
  const names = [...byName.keys()].slice(0, 5);
  const terms = [...new Set(names.map((name) => name.split(/\s+/)[0]))]
    .filter((term) => !names.includes(term))
    .slice(0, 3);

  function focusFirstOption() {
    panel.current
      ?.querySelector<HTMLButtonElement>(".care-search-option")
      ?.focus();
  }

  function dismiss() {
    restoreFocus.current = true;
    setOpen(false);
  }

  function submit(query: string) {
    onSearch(query);
    if (open) dismiss();
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        <form
          className="care-search"
          role="search"
          ref={form}
          onClick={() => {
            input.current?.focus();
            setOpen(true);
          }}
          onSubmit={(event) => {
            event.preventDefault();
            submit(value);
          }}
        >
          <img src={searchIcon} alt="" />
          <label className="care-sr-only" htmlFor={inputId}>
            {text("Search for a doctor or resource")}
          </label>
          <input
            id={inputId}
            ref={input}
            type="search"
            autoComplete="off"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls={open ? panelId : undefined}
            placeholder={text("Search for a doctor or resource")}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "ArrowDown") return;
              event.preventDefault();
              if (open) focusFirstOption();
              else {
                focusOptionsOnOpen.current = true;
                setOpen(true);
              }
            }}
          />
        </form>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          id={panelId}
          ref={panel}
          className="doctor-theme care-search-panel"
          dir={locale.startsWith("ar") ? "rtl" : "ltr"}
          align="start"
          sideOffset={8}
          collisionPadding={12}
          aria-label={text("Search by name")}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            if (focusOptionsOnOpen.current) focusFirstOption();
            focusOptionsOnOpen.current = false;
          }}
          onInteractOutside={(event) => {
            if (
              event.target instanceof Node &&
              form.current?.contains(event.target)
            ) {
              event.preventDefault();
            }
          }}
          onEscapeKeyDown={() => {
            restoreFocus.current = true;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (restoreFocus.current) input.current?.focus();
            restoreFocus.current = false;
          }}
        >
          <header className="care-search-panel-heading">
            <h2>{text("Search by name")}</h2>
            <button
              className="care-search-close"
              type="button"
              aria-label={text("Close search")}
              onClick={dismiss}
            >
              <img src={closeIcon} alt="" />
            </button>
          </header>
          <p>{text("Try part of a resource name.")}</p>
          {terms.map((term) => (
            <button
              key={term}
              type="button"
              className="shell-menu-action care-search-option"
              onClick={() => submit(term)}
            >
              <bdi>{term}</bdi>
            </button>
          ))}
          {terms.length > 0 && <div className="care-search-divider" />}
          {names.map((name) => {
            const resource = byName.get(name);
            return (
              <button
                key={name}
                type="button"
                className="shell-menu-action care-search-option"
                onClick={() => submit(name)}
              >
                {resource ? (
                  <IdentityLabel
                    name={name}
                    src={resource.avatarUrl}
                    type={resource.type}
                    size={24}
                  />
                ) : <bdi>{name}</bdi>}
              </button>
            );
          })}
          <button
            type="button"
            className="shell-menu-action care-search-option"
            onClick={() => submit("")}
          >
            {text("Clear search")}
          </button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}


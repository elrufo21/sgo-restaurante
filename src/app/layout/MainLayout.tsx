import { Outlet, Link, useLocation, useMatches, useNavigate, useNavigation } from "react-router";
import {
  DollarSign,
  LoaderCircle,
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  Armchair,
  ClipboardList,
  Wallet,
  BookOpen,
  BarChart3,
  Wrench,
  Settings,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Dialog from "@mui/material/Dialog";
import { toast } from "@/shared/ui/toast";
import UserFormBase from "@/app/maintenance/users/components/UserFormBase";
import { PASSWORD_EXPIRATION_LOCK_ENABLED } from "@/shared/config/api";
import { useDialogStore } from "@/app/store/dialog.store";
import { useAuthStore } from "@/app/auth/store/auth.store";
import { useUsersStore } from "@/app/maintenance/users/store/users.store";
import { usePermissionStore } from "@/shared/security/permissionStore";
import { canAccessNavigation, navigationPaths } from "@/app/guards/ModuleAccessGuard";
import type { User } from "@/app/maintenance/users/store/users.store";

const PASSWORD_POLICY_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{6,}$/;
const PASSWORD_POLICY_MESSAGE =
  "La contrasena debe tener minimo 6 caracteres, una mayuscula, una minuscula y un numero";

export default function MainLayout() {
  const navigate = useNavigate();
  const navigation = useNavigation();
  const location = useLocation();
  const loadingTables = navigation.state !== "idle" && navigation.location?.pathname === "/sales/tables";
  const [slowTablesLoading, setSlowTablesLoading] = useState(false);
  useEffect(() => {
    if (!loadingTables) {
      setSlowTablesLoading(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowTablesLoading(true), 12000);
    return () => window.clearTimeout(timer);
  }, [loadingTables]);
  const permissions = usePermissionStore((s) => s.permissions);
  const [open, setOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => {
    if (mobileOpen && permissions.includes("VENTAS.MESAS")) {
      void import("@/app/tables/pages/TablesBoardPage").catch(() => {});
    }
  }, [mobileOpen, permissions]);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const openMenuRef = useRef<HTMLButtonElement>(null);
  const closeMenuRef = useRef<HTMLButtonElement>(null);
  const userMenuContainerRef = useRef<HTMLDivElement | null>(null);
  const [search, setSearch] = useState(""); // 🔍 buscador
  const { pathname } = location;
  const [reportsOpen, setReportsOpen] = useState(() => pathname.startsWith("/reports/"));
  useEffect(() => {
    if (pathname.startsWith("/reports/")) setReportsOpen(true);
  }, [pathname]);
  const matches = useMatches();
  const currentRoute = [...matches].reverse().find((match) =>
    (match.handle as { breadcrumb?: { label: string }[] } | undefined)?.breadcrumb?.length,
  );
  const breadcrumbs = (currentRoute?.handle as { breadcrumb?: { label: string }[] } | undefined)?.breadcrumb ?? [];
  const currentLabel = breadcrumbs.at(-1)?.label;
  const previousLabel = breadcrumbs.at(-2)?.label;
  const pageTitle = currentLabel && previousLabel && /^(crear|editar|ver|listado)$/i.test(currentLabel)
    ? `${previousLabel} · ${currentLabel}`
    : currentLabel || "Panel de Control";
  const openDialog = useDialogStore((state) => state.openDialog);

  const user = useAuthStore((state) => state.user);
  const passwordExpiresAt = useAuthStore((state) => state.passwordExpiresAt);
  const isPasswordExpired = useAuthStore((state) => state.isPasswordExpired);
  const logout = useAuthStore((state) => state.logout);

  const users = useUsersStore((state) => state.users);
  const fetchUsers = useUsersStore((state) => state.fetchUsers);
  const updateUser = useUsersStore((state) => state.updateUser);

  const passwordDialogOpenedRef = useRef(false);
  const resolvingUserRef = useRef(false);
  const userLoadErrorNotifiedRef = useRef(false);
  const authSessionUserIdentity = useMemo(() => {
    const toPositiveNumber = (value: unknown) => {
      const n = Number(value);
      return Number.isFinite(n) && n > 0 ? n : 0;
    };
    const normalizeId = (value: unknown) => String(value ?? "").trim();

    const normalizeAlias = (value: unknown) =>
      String(value ?? "")
        .trim()
        .toLowerCase();

    const stateUserIdRaw = normalizeId(user?.id);
    const statePersonalIdRaw = normalizeId(user?.personalId);
    const stateUserId = toPositiveNumber(user?.id);
    const statePersonalId = toPositiveNumber(user?.personalId);
    const stateAlias = normalizeAlias(user?.username);

    if (typeof window === "undefined") {
      return {
        userIdRaw: stateUserIdRaw,
        personalIdRaw: statePersonalIdRaw,
        userId: stateUserId,
        personalId: statePersonalId,
        alias: stateAlias,
      };
    }

    try {
      const raw = window.localStorage.getItem("sgo.auth.session");
      if (!raw) {
        return {
          userIdRaw: stateUserIdRaw,
          personalIdRaw: statePersonalIdRaw,
          userId: stateUserId,
          personalId: statePersonalId,
          alias: stateAlias,
        };
      }
      const parsed = JSON.parse(raw) as {
        id?: unknown;
        usuarioID?: unknown;
        user?: {
          id?: unknown;
          userId?: unknown;
          usuarioID?: unknown;
          personalId?: unknown;
          username?: unknown;
          UsuarioAlias?: unknown;
        };
      } | null;

      const storageUserId =
        toPositiveNumber(parsed?.user?.id) ||
        toPositiveNumber(parsed?.user?.userId) ||
        toPositiveNumber(parsed?.user?.usuarioID) ||
        toPositiveNumber(parsed?.usuarioID) ||
        toPositiveNumber(parsed?.id);
      const storageUserIdRaw =
        normalizeId(parsed?.user?.id) ||
        normalizeId(parsed?.user?.userId) ||
        normalizeId(parsed?.user?.usuarioID) ||
        normalizeId(parsed?.usuarioID) ||
        normalizeId(parsed?.id);
      const storagePersonalId = toPositiveNumber(parsed?.user?.personalId);
      const storagePersonalIdRaw = normalizeId(parsed?.user?.personalId);
      const storageAlias =
        normalizeAlias(parsed?.user?.username) ||
        normalizeAlias(parsed?.user?.UsuarioAlias);

      return {
        userIdRaw: stateUserIdRaw || storageUserIdRaw,
        personalIdRaw: statePersonalIdRaw || storagePersonalIdRaw,
        userId: stateUserId || storageUserId,
        personalId: statePersonalId || storagePersonalId,
        alias: stateAlias || storageAlias,
      };
    } catch {
      return {
        userIdRaw: stateUserIdRaw,
        personalIdRaw: statePersonalIdRaw,
        userId: stateUserId,
        personalId: statePersonalId,
        alias: stateAlias,
      };
    }
  }, [user?.id, user?.personalId, user?.username]);

  const hasSessionIdentity = useMemo(() => {
    const identity = authSessionUserIdentity;
    return Boolean(
      identity.userId ||
      identity.personalId ||
      identity.userIdRaw ||
      identity.personalIdRaw ||
      identity.alias,
    );
  }, [authSessionUserIdentity]);
  const userInitial =
    user?.displayName?.charAt(0)?.toUpperCase() ||
    user?.username?.charAt(0)?.toUpperCase() ||
    "?";
  const userSessionLabel = useMemo(() => {
    const record = user as Record<string, unknown> | null | undefined;
    const role = String(record?.role ?? "").trim();
    return role || "Sesión activa";
  }, [user]);

  const passwordExpirationDateLabel = useMemo(() => {
    if (!passwordExpiresAt) return "fecha no disponible";
    const parsed = Date.parse(passwordExpiresAt);
    if (Number.isNaN(parsed)) return passwordExpiresAt;
    return new Date(parsed).toLocaleDateString("es-PE");
  }, [passwordExpiresAt]);

  const currentUserForPasswordUpdate = useMemo<User | null>(() => {
    const { userId, personalId, alias } = authSessionUserIdentity;
    if (!userId && !personalId && !alias) return null;

    return (
      users.find((item) => Number(item.UsuarioID) === userId) ??
      users.find((item) => Number(item.PersonalId) === personalId) ??
      users.find(
        (item) =>
          String(item.UsuarioAlias ?? "")
            .trim()
            .toLowerCase() === alias,
      ) ??
      null
    );
  }, [authSessionUserIdentity, users]);

  const resolveCurrentUserFromStore = useCallback((): User | null => {
    const { userId, personalId, alias, userIdRaw, personalIdRaw } =
      authSessionUserIdentity;
    if (!userId && !personalId && !alias && !userIdRaw && !personalIdRaw)
      return null;

    const rows = useUsersStore.getState().users;
    const normalizeId = (value: unknown) => String(value ?? "").trim();
    const rowMatchesRawId = (row: User) =>
      normalizeId(row.UsuarioID) === userIdRaw ||
      normalizeId(row.PersonalId) === personalIdRaw ||
      normalizeId(row.UsuarioID) === personalIdRaw ||
      normalizeId(row.PersonalId) === userIdRaw;

    return (
      rows.find((item) => Number(item.UsuarioID) === userId) ??
      rows.find((item) => Number(item.PersonalId) === personalId) ??
      rows.find((item) => Number(item.UsuarioID) === personalId) ??
      rows.find((item) => Number(item.PersonalId) === userId) ??
      rows.find((item) => rowMatchesRawId(item)) ??
      rows.find(
        (item) =>
          String(item.UsuarioAlias ?? "")
            .trim()
            .toLowerCase() === alias,
      ) ??
      null
    );
  }, [authSessionUserIdentity]);

  const ensureCurrentUserLoaded =
    useCallback(async (): Promise<User | null> => {
      const inMemory = resolveCurrentUserFromStore();
      if (inMemory) return inMemory;

      const attempts: Array<"" | "ACTIVO" | "INACTIVO"> = [
        "",
        "ACTIVO",
        "INACTIVO",
      ];
      for (const estado of attempts) {
        await fetchUsers(estado);
        const found = resolveCurrentUserFromStore();
        if (found) return found;
      }

      return null;
    }, [fetchUsers, resolveCurrentUserFromStore]);

  const openPasswordExpiredDialog = useCallback(
    (row: User) => {
      openDialog({
        title: "Cambiar la contraseña",
        content: (
          <div className="space-y-3">
            <p className="text-sm text-slate-700">
              Tu clave ha vencido. Debes cambiar la contraseña para continuar
              usando el sistema.
            </p>
            <p className="text-sm text-slate-700">
              Fecha de vencimiento:{" "}
              <span className="font-semibold">
                {passwordExpirationDateLabel}
              </span>
            </p>
            <UserFormBase
              variant="modal"
              mode="edit"
              fieldsMode="password-only"
              initialData={row}
              onSave={() => true}
            />
          </div>
        ),
        confirmText: "Guardar contraseña",
        cancelText: "Cerrar sesión",
        maxWidth: "sm",
        fullWidth: true,
        disableBackdropClose: true,
        onCancel: () => {
          logout();
          navigate("/login", { replace: true });
        },
        onConfirm: async (rawData) => {
          const data = (rawData ?? {}) as Partial<User> & {
            ConfirmClave?: string;
          };

          const password = data.UsuarioClave ?? "";
          const confirmPassword = data.ConfirmClave ?? "";

          if (!password || !confirmPassword || password !== confirmPassword) {
            toast.error("Las contrasenas no coinciden");
            return false;
          }

          if (!PASSWORD_POLICY_REGEX.test(password)) {
            toast.error(PASSWORD_POLICY_MESSAGE);
            return false;
          }

          const updated = await updateUser(row.UsuarioID, {
            PersonalId: Number(data.PersonalId ?? row.PersonalId ?? 0),
            UsuarioAlias: (
              data.UsuarioAlias ??
              row.UsuarioAlias ??
              user?.username ??
              ""
            ).trim(),
            UsuarioClave: password,
            UsuarioFechaReg:
              data.UsuarioFechaReg ??
              row.UsuarioFechaReg ??
              new Date().toISOString(),
            UsuarioEstado: data.UsuarioEstado ?? row.UsuarioEstado ?? "ACTIVO",
            UsuarioSerie: data.UsuarioSerie ?? row.UsuarioSerie ?? "B001",
            EnviaBoleta: data.EnviaBoleta ?? row.EnviaBoleta ?? 0,
            EnviarFactura: data.EnviarFactura ?? row.EnviarFactura ?? 0,
            EnviaNC: data.EnviaNC ?? row.EnviaNC ?? 0,
            EnviaND: data.EnviaND ?? row.EnviaND ?? 0,
            Administrador: data.Administrador ?? row.Administrador ?? 0,
            area: row.area,
          });

          if (!updated) {
            toast.error("No se pudo actualizar la contraseña.");
            return false;
          }

          await fetchUsers("ACTIVO");
          toast.success("Contrasena actualizada correctamente");
          logout();
          navigate("/login", { replace: true });
          return true;
        },
      });
    },
    [
      fetchUsers,
      openDialog,
      logout,
      navigate,
      passwordExpirationDateLabel,
      updateUser,
      user?.username,
    ],
  );

  useEffect(() => {
    if (!PASSWORD_EXPIRATION_LOCK_ENABLED || !isPasswordExpired) {
      passwordDialogOpenedRef.current = false;
      resolvingUserRef.current = false;
      userLoadErrorNotifiedRef.current = false;
      return;
    }

    if (!hasSessionIdentity) return;
    if (passwordDialogOpenedRef.current) return;
    if (resolvingUserRef.current) return;

    let cancelled = false;
    resolvingUserRef.current = true;

    const run = async () => {
      const row =
        currentUserForPasswordUpdate ?? (await ensureCurrentUserLoaded());
      if (cancelled) return;

      if (!row) {
        if (!userLoadErrorNotifiedRef.current) {
          userLoadErrorNotifiedRef.current = true;
          toast.error(
            "No se pudo cargar el usuario completo para cambiar la contraseña.",
          );
        }
        return;
      }

      userLoadErrorNotifiedRef.current = false;
      passwordDialogOpenedRef.current = true;
      openPasswordExpiredDialog(row);
    };

    void run().finally(() => {
      if (!cancelled) {
        resolvingUserRef.current = false;
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    currentUserForPasswordUpdate,
    ensureCurrentUserLoaded,
    hasSessionIdentity,
    isPasswordExpired,
    openPasswordExpiredDialog,
  ]);

  useEffect(() => {
    setMobileOpen(false);
    setUserMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen || typeof document === "undefined") return;
    closeMenuRef.current?.focus();
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = () => {
      if (desktop.matches) setMobileOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };
    desktop.addEventListener("change", closeOnDesktop);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      desktop.removeEventListener("change", closeOnDesktop);
      document.removeEventListener("keydown", onKeyDown);
      openMenuRef.current?.focus();
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (!userMenuOpen || typeof document === "undefined") return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (userMenuContainerRef.current?.contains(target)) return;
      setUserMenuOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [userMenuOpen]);

  const navItems = [
    {
      label: "Ventas",
      to: "/sales/pos",
      icon: <DollarSign size={18} />,
    },
    {
      label: "Mesas",
      to: "/sales/tables",
      icon: <Armchair size={18} />,
    },
    {
      label: "Nota Pedido",
      to: "/sales/order_notes",
      icon: <ClipboardList size={18} />,
    },
    {
      label: "Control de Caja",
      to: "/cash_flow_control",
      icon: <Wallet size={18} />,
    },
    {
      label: "Caja Chica",
      to: "/petty-cash-movements",
      icon: <Wallet size={18} />,
    },
    {
      label: "Reporte de ventas",
      to: "/reports/sales",
      icon: <BarChart3 size={18} />,
    },
    {
      label: "Resumen de ventas por producto",
      to: "/reports/sales-products",
      icon: <ClipboardList size={18} />,
    },
    {
      label: "Contabilidad",
      to: "/accounting",
      icon: <BookOpen size={18} />,
    },
    {
      label: "Mantenimiento",
      to: "/maintenance",
      icon: <Wrench size={18} />,
    },
    {
      label: "Configuración",
      to: "/configuration",
      icon: <Settings size={18} />,
    },
  ]
    .filter((item) => canAccessNavigation(item.to, permissions))
    .sort((a, b) => navigationPaths.indexOf(a.to) - navigationPaths.indexOf(b.to));

  // Render de items del menú
  const renderNavItem = (
    item: (typeof navItems)[0],
    alwaysShowLabel = false,
  ) => {
    const active = pathname === item.to || pathname.startsWith(item.to + "/");

    return (
      <Link
        key={item.to}
        to={item.to}
        className={`group flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200 ${
          !open && !alwaysShowLabel ? "justify-center" : "justify-start"
        } ${
          active
            ? "bg-slate-700 text-white shadow-sm"
            : "text-slate-200 hover:bg-slate-700/70 hover:text-white"
        }`}
        title={!open && !alwaysShowLabel ? item.label : undefined}
        onClick={() => setMobileOpen(false)}
      >
        {open || alwaysShowLabel ? <ChevronRight size={16} className="shrink-0" aria-hidden="true" /> : item.icon}
        {(open || alwaysShowLabel) && (
          <span className="truncate">{item.label}</span>
        )}
      </Link>
    );
  };

  const renderNavigation = (alwaysShowLabel = false) => {
    const query = search.trim().toLocaleLowerCase();
    const reports = navItems.filter((item) => item.to.startsWith("/reports/"));
    const matchingReports = !query || "reportes".includes(query) ? reports : reports.filter((item) => item.label.toLocaleLowerCase().includes(query));
    let reportsRendered = false;
    return navItems.map((item) => {
      if (!item.to.startsWith("/reports/")) return !query || item.label.toLocaleLowerCase().includes(query) ? renderNavItem(item, alwaysShowLabel) : null;
      if (reportsRendered) return null;
      reportsRendered = true;
      if (!matchingReports.length) return null;
      const showLabel = open || alwaysShowLabel;
      const expanded = showLabel && (reportsOpen || Boolean(query));
      const active = reports.some((report) => pathname === report.to || pathname.startsWith(report.to + "/"));
      return <div key="reportes">
        <button type="button" aria-label="Reportes" aria-expanded={expanded} title={showLabel ? undefined : "Reportes"}
          onClick={() => { if (!showLabel) { setOpen(true); setReportsOpen(true); } else setReportsOpen((value) => !value); }}
          className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${showLabel ? "justify-start" : "justify-center"} ${active ? "bg-slate-700 text-white" : "text-slate-200 hover:bg-slate-700/70 hover:text-white"}`}>
          {showLabel ? <><ChevronDown size={16} aria-hidden="true" className="shrink-0" /><span className="truncate text-left">Reportes</span></> : <BarChart3 size={20} aria-hidden="true" />}
        </button>
        {expanded && <div className="ml-3 mt-1 space-y-1 border-l border-slate-600 pl-2">{matchingReports.map((report) => renderNavItem(report, alwaysShowLabel))}</div>}
      </div>;
    });
  };

  return (
    <div className="flex h-dvh min-h-0 overflow-hidden bg-slate-100">
      <aside
        className={`hidden shrink-0 flex-col bg-[#1f2b30] shadow-xl transition-all duration-300 lg:flex ${
          open
            ? "w-[var(--app-shell-sidebar-open)]"
            : "w-[var(--app-shell-sidebar-collapsed)]"
        }`}
      >
        <div className="relative flex items-center border-b border-slate-700/70 px-3 py-3">
          <h1
            className={`truncate text-base font-semibold text-white transition-opacity duration-300 ${
              open ? "opacity-100" : "opacity-0"
            }`}
          >
            SGO VENTAS
          </h1>

          <button
            type="button"
            aria-label={open ? "Contraer menú" : "Expandir menú"}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className={`ml-auto rounded-md p-2 text-white transition-colors hover:bg-slate-700 ${
              !open ? "absolute right-2 top-1/2 -translate-y-1/2" : ""
            }`}
          >
            <Menu size={20} />
          </button>
        </div>

        {open && (
          <div className="mt-3 px-3">
            <input
              type="text"
              placeholder="Buscar módulo..."
              data-no-uppercase="true"
              className="h-10 w-full rounded-md border border-slate-600 bg-slate-800 px-3 text-sm text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400/50"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        )}

        {/* Navegación */}
        <nav className="mt-4 flex flex-1 flex-col gap-1 overflow-y-auto px-2 pb-3">
          {renderNavigation()}
        </nav>

        <div className="border-t border-slate-700/70 px-3 py-3 text-center text-xs text-slate-400">
          {open && "© 2025 SAPECHI"}
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#222d32]/55 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        id="mobile-navigation"
        inert={!mobileOpen}
        className={`fixed left-0 top-0 z-50 flex h-dvh w-72 max-w-[88vw] flex-col bg-[#1f2b30] text-white shadow-xl transition-transform duration-300 lg:hidden ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-700/70 px-4 py-3">
          <h1 className="text-base font-semibold text-white">SGO VENTAS</h1>
          <button
            type="button"
            aria-label="Cerrar menú"
            ref={closeMenuRef}
            onClick={() => setMobileOpen(false)}
            className="grid size-11 place-items-center rounded-md transition-colors hover:bg-slate-700"
          >
            <X size={20} />
          </button>
        </div>

        <div className="mt-3 px-3">
          <input
            type="text"
            placeholder="Buscar módulo..."
            data-no-uppercase="true"
            className="h-11 w-full rounded-md border border-slate-600 bg-slate-800 px-3 text-sm text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400/50"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <nav className="mt-4 flex flex-1 flex-col gap-1 overflow-y-auto px-2 pb-4">
          {renderNavigation(true)}
        </nav>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" inert={mobileOpen}>
        <header className="h-[var(--app-shell-header-h)] shrink-0 bg-[#96312a] px-2 text-white shadow sm:px-4 lg:px-5 xl:px-6">
          <div className="mx-auto flex h-full w-full max-w-[var(--app-shell-content-max)] items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <button
                type="button"
                aria-label="Abrir menú"
                ref={openMenuRef}
                aria-expanded={mobileOpen}
                aria-controls="mobile-navigation"
                className="grid size-11 shrink-0 place-items-center rounded-md transition-colors hover:bg-slate-500 lg:hidden"
                onClick={() => setMobileOpen(true)}
              >
                <Menu size={20} />
              </button>
              <h2 className="line-clamp-1 text-base font-semibold sm:text-lg lg:text-xl">
                {pageTitle}
              </h2>
            </div>

            <div ref={userMenuContainerRef} className="relative shrink-0">
              <button
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-2 py-1.5 shadow-sm backdrop-blur-sm transition-colors hover:bg-white/20 sm:gap-3 sm:px-3 sm:py-2"
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                aria-label="Menú de usuario"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-900 sm:h-9 sm:w-9">
                  {userInitial}
                </div>
                <div className="hidden min-w-0 sm:flex flex-col text-left leading-tight text-white">
                  <span className="max-w-40 truncate text-sm font-semibold xl:max-w-64">
                    {user?.displayName ?? user?.username ?? "Usuario"}
                  </span>
                  <span className="text-[11px] text-slate-200">
                    {userSessionLabel}
                  </span>
                </div>
                <ChevronDown size={16} className="text-white/80" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 z-50 mt-2 w-44 rounded-lg border border-slate-100 bg-white text-slate-800 shadow-lg">
                  <button
                    className="w-full rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-slate-50"
                    onClick={() => {
                      setUserMenuOpen(false);
                      logout();
                      navigate("/login", { replace: true });
                    }}
                  >
                    Cerrar sesión
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="app-main-scroll min-h-0 min-w-0 flex-1 overflow-auto bg-slate-100 px-[var(--app-shell-main-px)] py-[var(--app-shell-main-py)]">
          <div className="mx-auto w-full max-w-[var(--app-shell-content-max)]">
            <Dialog
              open={loadingTables}
              aria-labelledby="loading-tables-title"
            >
              <div role="status" aria-live="polite" className="flex min-w-64 flex-col items-center gap-3 px-8 py-7 text-center">
                <LoaderCircle aria-hidden="true" className="h-9 w-9 animate-spin text-cyan-700 motion-reduce:animate-none" />
                <p id="loading-tables-title" className="text-base font-semibold text-slate-800">Cargando mesas...</p>
                <p className="text-sm text-slate-500">
                  {slowTablesLoading ? "La carga está tardando más de lo esperado." : "Espera un momento."}
                </p>
                {slowTablesLoading && (
                  <button
                    type="button"
                    className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    onClick={() => navigate(`${location.pathname}${location.search}${location.hash}`, { replace: true, state: location.state })}
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </Dialog>
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

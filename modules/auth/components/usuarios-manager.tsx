"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { KeyRound, ShieldCheck, UserPlus, UserX, UserCheck } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { RolCodigo } from "@/modules/auth/schemas/usuario.schema";

type UsuarioItem = {
  id: string;
  username: string;
  correo: string;
  nombre: string;
  activo: boolean;
  roles: RolCodigo[];
};

type RolDef = {
  codigo: RolCodigo;
  nombre: string;
  descripcion: string;
};

type UsuariosManagerProps = {
  usuarios: UsuarioItem[];
  rolesCatalogo: RolDef[];
};

const selectClass =
  "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const labelClass = "text-xs font-medium";

export function UsuariosManager({
  usuarios,
  rolesCatalogo,
}: UsuariosManagerProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  // Modal de creación
  const [crearOpen, setCrearOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [correo, setCorreo] = useState("");
  const [nombre, setNombre] = useState("");
  const [password, setPassword] = useState("");
  const [rolNuevo, setRolNuevo] = useState<RolCodigo>("OPERADOR_SORTEOS");

  // Modal de restablecer clave
  const [resetTarget, setResetTarget] = useState<UsuarioItem | null>(null);
  const [resetPassword, setResetPassword] = useState("");

  // Confirmación de activar/desactivar
  const [toggleTarget, setToggleTarget] = useState<UsuarioItem | null>(null);

  function limpiarFormCreacion() {
    setUsername("");
    setCorreo("");
    setNombre("");
    setPassword("");
    setRolNuevo("OPERADOR_SORTEOS");
  }

  function crearUsuario(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await fetch("/api/usuarios", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          username,
          correo,
          nombre,
          password,
          roles: [rolNuevo],
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error?.message ?? "No se pudo crear el usuario");
        return;
      }
      toast.success(`Usuario @${body.data?.username} creado`);
      limpiarFormCreacion();
      setCrearOpen(false);
      router.refresh();
    });
  }

  function cambiarRol(usuarioId: string, rol: RolCodigo) {
    startTransition(async () => {
      const res = await fetch(`/api/usuarios/${usuarioId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ roles: [rol] }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error?.message ?? "No se pudo actualizar el rol");
        return;
      }
      toast.success("Rol actualizado");
      router.refresh();
    });
  }

  function confirmarToggleActivo() {
    const target = toggleTarget;
    if (!target) return;
    setToggleTarget(null);
    startTransition(async () => {
      const res = await fetch(`/api/usuarios/${target.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ activo: !target.activo }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error?.message ?? "No se pudo cambiar el estado");
        return;
      }
      toast.success(target.activo ? "Usuario desactivado" : "Usuario activado");
      router.refresh();
    });
  }

  function guardarNuevaPassword(e: React.FormEvent) {
    e.preventDefault();
    const target = resetTarget;
    if (!target) return;
    if (resetPassword.trim().length < 6) {
      toast.error("La contraseña debe tener al menos 6 caracteres");
      return;
    }
    startTransition(async () => {
      const res = await fetch(`/api/usuarios/${target.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: resetPassword }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error?.message ?? "No se pudo cambiar la contraseña");
        return;
      }
      toast.success("Contraseña restablecida");
      setResetTarget(null);
      setResetPassword("");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {rolesCatalogo.map((r) => (
          <div key={r.codigo} className="rounded-2xl border bg-card p-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-indigo-500" />
              <span className="text-sm font-bold text-foreground">
                {r.nombre}
              </span>
            </div>
            <p className="mt-1 font-mono text-[11px] text-indigo-500">
              {r.codigo}
            </p>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {r.descripcion}
            </p>
          </div>
        ))}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle className="text-base">
            Usuarios registrados ({usuarios.length})
          </CardTitle>
          <Button type="button" size="sm" onClick={() => setCrearOpen(true)}>
            <UserPlus className="size-4" />
            Nuevo usuario
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Usuario</TableHead>
                <TableHead>Nombre</TableHead>
                <TableHead>Correo</TableHead>
                <TableHead>Rol</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {usuarios.map((u) => {
                const rolActual = u.roles[0] ?? "CONSULTA";
                return (
                  <TableRow key={u.id}>
                    <TableCell className="font-mono text-sm">
                      @{u.username}
                    </TableCell>
                    <TableCell className="font-medium">{u.nombre}</TableCell>
                    <TableCell className="text-sm">{u.correo}</TableCell>
                    <TableCell>
                      <select
                        value={rolActual}
                        disabled={pending}
                        onChange={(e) =>
                          cambiarRol(u.id, e.target.value as RolCodigo)
                        }
                        aria-label={`Rol de ${u.username}`}
                        className="h-8 rounded-lg border border-input bg-transparent px-2 text-xs outline-none focus-visible:border-ring"
                      >
                        {rolesCatalogo.map((r) => (
                          <option key={r.codigo} value={r.codigo}>
                            {r.nombre}
                          </option>
                        ))}
                      </select>
                    </TableCell>
                    <TableCell>
                      {u.activo ? (
                        <Badge>Activo</Badge>
                      ) : (
                        <Badge variant="secondary">Inactivo</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setResetTarget(u);
                            setResetPassword("");
                          }}
                        >
                          <KeyRound className="size-3.5" />
                          Clave
                        </Button>
                        <Button
                          type="button"
                          variant={u.activo ? "outline" : "secondary"}
                          size="sm"
                          disabled={pending}
                          onClick={() => setToggleTarget(u)}
                        >
                          {u.activo ? (
                            <>
                              <UserX className="size-3.5" />
                              Desactivar
                            </>
                          ) : (
                            <>
                              <UserCheck className="size-3.5" />
                              Reactivar
                            </>
                          )}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog
        open={crearOpen}
        onOpenChange={(open) => {
          setCrearOpen(open);
          if (!open) limpiarFormCreacion();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="size-4 text-indigo-500" />
              Crear nuevo usuario
            </DialogTitle>
            <DialogDescription>
              Asigne credenciales de acceso y el rol operativo dentro del
              sistema.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={crearUsuario} className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="u-username" className={labelClass}>
                  Usuario
                </label>
                <Input
                  id="u-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="jperez"
                  required
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="u-nombre" className={labelClass}>
                  Nombre completo
                </label>
                <Input
                  id="u-nombre"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Juan Pérez"
                  required
                />
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="u-correo" className={labelClass}>
                Correo
              </label>
              <Input
                id="u-correo"
                type="email"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                placeholder="jperez@empresa.com"
                required
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="u-password" className={labelClass}>
                  Contraseña (mín. 6)
                </label>
                <Input
                  id="u-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  required
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="u-rol" className={labelClass}>
                  Rol operativo
                </label>
                <select
                  id="u-rol"
                  value={rolNuevo}
                  onChange={(e) => setRolNuevo(e.target.value as RolCodigo)}
                  className={selectClass}
                >
                  {rolesCatalogo.map((r) => (
                    <option key={r.codigo} value={r.codigo}>
                      {r.nombre}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCrearOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Creando…" : "Crear usuario"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={resetTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setResetTarget(null);
            setResetPassword("");
          }
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="size-4 text-indigo-500" />
              Restablecer contraseña
            </DialogTitle>
            <DialogDescription>
              Nueva contraseña para{" "}
              <strong className="font-mono">@{resetTarget?.username}</strong> (
              {resetTarget?.nombre}).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={guardarNuevaPassword} className="grid gap-4">
            <div className="space-y-1">
              <label htmlFor="u-reset-password" className={labelClass}>
                Nueva contraseña (mín. 6 caracteres)
              </label>
              <Input
                id="u-reset-password"
                type="password"
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                placeholder="••••••"
                required
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setResetTarget(null);
                  setResetPassword("");
                }}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Guardando…" : "Restablecer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={toggleTarget !== null}
        onOpenChange={(open) => {
          if (!open) setToggleTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {toggleTarget?.activo
                ? "¿Desactivar usuario?"
                : "¿Reactivar usuario?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {toggleTarget?.activo ? (
                <>
                  <strong className="font-mono">
                    @{toggleTarget?.username}
                  </strong>{" "}
                  ({toggleTarget?.nombre}) no podrá iniciar sesión ni operar el
                  sistema hasta que sea reactivado.
                </>
              ) : (
                <>
                  <strong className="font-mono">
                    @{toggleTarget?.username}
                  </strong>{" "}
                  ({toggleTarget?.nombre}) podrá iniciar sesión y operar el
                  sistema nuevamente.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmarToggleActivo}>
              {toggleTarget?.activo ? "Desactivar" : "Reactivar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

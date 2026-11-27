"use client";

import type { ReglaEntidad, ReglaOperador } from "@/generated/prisma/enums";
import {
  getCampoDef,
  getOperadorLabel,
} from "@/modules/sorteos/lib/reglas-catalogo";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export type ReglaTooltipData = {
  id: string;
  entidad: ReglaEntidad;
  campo: string;
  operador: ReglaOperador;
  valor: string;
  activo: boolean;
};

export function formatReglaValor(
  tipo: string | undefined,
  valor: string,
): string {
  if (tipo === "booleano") return valor === "true" ? "Verdadero" : "Falso";
  if (tipo === "meses") return `${valor} meses`;
  return valor;
}

export function ReglasTooltip({
  reglas,
  children,
}: {
  reglas: ReglaTooltipData[];
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<span className="inline-flex cursor-help" />}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side="top" className="w-72 max-w-72">
        <p className="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Reglas de elegibilidad
        </p>
        {reglas.length === 0 ? (
          <p className="text-sm">
            Sin reglas: cualquier participante elegible puede ganar.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {reglas.map((r) => {
              const def = getCampoDef(r.entidad, r.campo);
              return (
                <li key={r.id} className="text-sm leading-snug">
                  <span
                    className={`mr-1.5 rounded px-1 py-0.5 text-[10px] font-semibold ${
                      r.entidad === "EMPRESA"
                        ? "bg-sky-500/15 text-sky-500"
                        : "bg-violet-500/15 text-violet-500"
                    }`}
                  >
                    {r.entidad === "EMPRESA" ? "Empresa" : "Empleado"}
                  </span>
                  {def?.label ?? r.campo}{" "}
                  <span className="text-muted-foreground">
                    {getOperadorLabel(def?.tipo, r.operador)}
                  </span>{" "}
                  <span className="font-medium">
                    {formatReglaValor(def?.tipo, r.valor)}
                  </span>
                  {!r.activo && (
                    <span className="ml-1 text-xs text-muted-foreground">
                      (inactiva)
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {reglas.some((r) => !r.activo) && (
          <p className="mt-1.5 text-xs text-muted-foreground">
            Las reglas inactivas no se aplican.
          </p>
        )}
      </TooltipContent>
    </Tooltip>
  );
}

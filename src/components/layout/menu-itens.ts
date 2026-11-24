import {
  Bell,
  CalendarDays,
  CalendarOff,
  History,
  Home,
  MapPin,
  Users,
  type LucideIcon,
} from "lucide-react";

export type ItemMenu = {
  href: string;
  rotulo: string;
  icone: LucideIcon;
  /** Itens de administração aparecem só para a coordenação (controle real no servidor). */
  admin?: boolean;
};

export const ITENS_MENU: ItemMenu[] = [
  { href: "/", rotulo: "Início", icone: Home },
  { href: "/escalas", rotulo: "Escalas", icone: CalendarDays },
  { href: "/folgas", rotulo: "Folgas", icone: CalendarOff },
  { href: "/avisos", rotulo: "Avisos", icone: Bell },
  { href: "/admin/usuarios", rotulo: "Usuários", icone: Users, admin: true },
  { href: "/admin/cadastros", rotulo: "Serviços e feriados", icone: MapPin, admin: true },
  { href: "/admin/auditoria", rotulo: "Auditoria", icone: History, admin: true },
];

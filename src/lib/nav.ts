import type { IconName } from "@/components/Icon";

export interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  /** Permission required to see this admin module (undefined = any admin) */
  perm?: string;
}
export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const publicNav = [
  { to: "/", label: "Home" },
  { to: "/theater", label: "Theater" },
  { to: "/film", label: "Film" },
  { to: "/events", label: "Events" },
  { to: "/announcements", label: "News" },
  { to: "/gallery", label: "Gallery" },
  { to: "/about", label: "About" },
  { to: "/join", label: "Join Us" },
  { to: "/contact", label: "Contact" },
];

export const adminNav: NavGroup[] = [
  { title: "Overview", items: [{ to: "/admin/dashboard", label: "Dashboard", icon: "grid" }] },
  {
    title: "Membership",
    items: [
      { to: "/admin/members", label: "Member Accounts", icon: "users", perm: "members.view" },
      { to: "/admin/applications", label: "Applications", icon: "clipboard", perm: "applications.view" },
      { to: "/admin/roles", label: "Admin Roles", icon: "shield", perm: "roles.view" },
      { to: "/admin/permissions", label: "Permissions", icon: "lock", perm: "permissions.view" },
    ],
  },
  {
    title: "Productions & Events",
    items: [
      { to: "/admin/theater", label: "Theater", icon: "star", perm: "theater.view" },
      { to: "/admin/films", label: "Films", icon: "film", perm: "films.view" },
      { to: "/admin/events", label: "Events", icon: "calendar", perm: "events.view" },
      { to: "/admin/assignments", label: "Assignments", icon: "list", perm: "events.view" },
      { to: "/admin/tickets", label: "Tickets", icon: "ticket", perm: "tickets.view" },
      { to: "/admin/finance", label: "Finance", icon: "dollar", perm: "finance.view" },
    ],
  },
  {
    title: "Publishing",
    items: [
      { to: "/admin/announcements", label: "Announcements", icon: "megaphone", perm: "announcements.view" },
      { to: "/admin/gallery", label: "Gallery", icon: "image", perm: "gallery.view" },
      { to: "/admin/content", label: "Site Content", icon: "file", perm: "content.view" },
      { to: "/admin/organization", label: "Organization", icon: "users", perm: "organization.view" },
      { to: "/admin/timeline", label: "Timeline", icon: "clock", perm: "timeline.view" },
      { to: "/admin/inquiries", label: "Inquiries", icon: "mail", perm: "inquiries.view" },
    ],
  },
  {
    title: "System",
    items: [
      { to: "/admin/reports", label: "Reports", icon: "chart", perm: "reports.view" },
      { to: "/admin/audit-logs", label: "Audit Logs", icon: "book", perm: "audit.view" },
      { to: "/admin/settings", label: "Settings", icon: "sliders" },
    ],
  },
];

export const memberNav: NavGroup[] = [
  { title: "Overview", items: [{ to: "/member/dashboard", label: "Dashboard", icon: "grid" }] },
  {
    title: "My Account",
    items: [
      { to: "/member/profile", label: "My Profile", icon: "user" },
      { to: "/member/membership", label: "Membership", icon: "ticket" },
      { to: "/member/settings", label: "Settings", icon: "sliders" },
    ],
  },
  {
    title: "Activities",
    items: [
      { to: "/member/activities", label: "Activities", icon: "list" },
      { to: "/member/calendar", label: "Calendar", icon: "calendar" },
      { to: "/member/rehearsals", label: "Rehearsals", icon: "clock" },
      { to: "/member/roles", label: "My Roles", icon: "star" },
      { to: "/member/auditions", label: "Auditions", icon: "film" },
      { to: "/member/volunteer", label: "Volunteer", icon: "heart" },
      { to: "/member/workshops", label: "Workshops", icon: "book" },
    ],
  },
  {
    title: "Community",
    items: [
      { to: "/member/announcements", label: "Announcements", icon: "megaphone" },
      { to: "/member/directory", label: "Directory", icon: "users" },
      { to: "/member/resources", label: "Resources & Minutes", icon: "file" },
      { to: "/member/documents", label: "Documents", icon: "clipboard" },
      { to: "/member/gallery", label: "Member Gallery", icon: "image" },
      { to: "/member/feedback", label: "Feedback", icon: "message" },
    ],
  },
];

export const memberBottomNav: NavItem[] = [
  { to: "/member/dashboard", label: "Home", icon: "home" },
  { to: "/member/calendar", label: "Calendar", icon: "calendar" },
  { to: "/member/roles", label: "My Roles", icon: "star" },
  { to: "/member/announcements", label: "News", icon: "megaphone" },
];

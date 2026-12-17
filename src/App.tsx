import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "@/context/AuthContext";
import { ToastProvider } from "@/components/ui";
import { PublicLayout } from "@/components/PublicLayout";
import { PortalLayout } from "@/components/PortalLayout";
import { FullPageSpinner, RequirePermission, RequirePortal } from "@/components/Guards";
import Home from "@/pages/public/Home";
import { ShowDetail, ShowsPage, TicketsPage } from "@/pages/public/Shows";
import { AnnouncementsPage, EventsPage, GalleryPage } from "@/pages/public/Community";
import About from "@/pages/public/About";
import { Contact, JoinUs } from "@/pages/public/Forms";
import Login from "@/pages/Login";
import { ForgotPassword, NotFound, SetPassword, Unauthorized } from "@/pages/AuthPages";
import { MemberDashboard, MemberMembership, MemberProfile, MemberSettings } from "@/pages/member/MemberAccount";
import {
  MemberActivities, MemberAnnouncements, MemberAuditions, MemberCalendar, MemberDirectory, MemberFeedback, MemberGallery,
  MemberRehearsals, MemberResources, MemberRoles, MemberVolunteer, MemberWorkshops,
} from "@/pages/member/MemberPages";

// Admin portal is code-split: public visitors never download it.
const lazyNamed = <T extends Record<string, React.ComponentType<any>>>(loader: () => Promise<T>, name: keyof T) =>
  lazy(async () => ({ default: (await loader())[name] }));

const Dashboard = lazyNamed(() => import("@/pages/admin/Overview"), "Dashboard");
const Reports = lazyNamed(() => import("@/pages/admin/Overview"), "Reports");
const AuditLogs = lazyNamed(() => import("@/pages/admin/Overview"), "AuditLogs");
const AdminSettings = lazyNamed(() => import("@/pages/admin/Overview"), "AdminSettings");
const MembersAdmin = lazy(() => import("@/pages/admin/Members"));
const ApplicationsAdmin = lazy(() => import("@/pages/admin/Applications"));
const RolesAdmin = lazyNamed(() => import("@/pages/admin/Access"), "RolesAdmin");
const PermissionsAdmin = lazyNamed(() => import("@/pages/admin/Access"), "PermissionsAdmin");
const TheaterAdmin = lazyNamed(() => import("@/pages/admin/Modules"), "TheaterAdmin");
const FilmsAdmin = lazyNamed(() => import("@/pages/admin/Modules"), "FilmsAdmin");
const EventsAdmin = lazyNamed(() => import("@/pages/admin/Modules"), "EventsAdmin");
const AssignmentsAdmin = lazyNamed(() => import("@/pages/admin/Modules"), "AssignmentsAdmin");
const TicketsAdmin = lazyNamed(() => import("@/pages/admin/Modules"), "TicketsAdmin");
const FinanceAdmin = lazyNamed(() => import("@/pages/admin/Modules"), "FinanceAdmin");
const GalleryAdmin = lazyNamed(() => import("@/pages/admin/Modules"), "GalleryAdmin");
const ContentAdmin = lazyNamed(() => import("@/pages/admin/Modules"), "ContentAdmin");
const AnnouncementsAdmin = lazyNamed(() => import("@/pages/admin/Modules"), "AnnouncementsAdmin");
const OrganizationAdmin = lazyNamed(() => import("@/pages/admin/Modules"), "OrganizationAdmin");
const TimelineAdmin = lazyNamed(() => import("@/pages/admin/Modules"), "TimelineAdmin");
const InquiriesAdmin = lazyNamed(() => import("@/pages/admin/Modules"), "InquiriesAdmin");

const guarded = (perm: string, el: React.ReactNode) => <RequirePermission perm={perm}>{el}</RequirePermission>;

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Suspense fallback={<FullPageSpinner />}>
            <Routes>
              {/* Public portal — no account needed */}
              <Route element={<PublicLayout />}>
                <Route index element={<Home />} />
                <Route path="theater" element={<ShowsPage kind="theater" />} />
                <Route path="theater/:id" element={<ShowDetail kind="theater" />} />
                <Route path="film" element={<ShowsPage kind="film" />} />
                <Route path="film/:id" element={<ShowDetail kind="film" />} />
                <Route path="events" element={<EventsPage />} />
                <Route path="tickets" element={<TicketsPage />} />
                <Route path="announcements" element={<AnnouncementsPage />} />
                <Route path="gallery" element={<GalleryPage />} />
                <Route path="about" element={<About />} />
                <Route path="join" element={<JoinUs />} />
                <Route path="contact" element={<Contact />} />
                <Route path="*" element={<NotFound />} />
              </Route>

              {/* ONE shared login for members and administrators */}
              <Route path="/login" element={<Login />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/set-password" element={<SetPassword />} />
              <Route path="/unauthorized" element={<Unauthorized />} />

              {/* Member portal */}
              <Route path="/member" element={<RequirePortal kind="member"><PortalLayout kind="member" /></RequirePortal>}>
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<MemberDashboard />} />
                <Route path="profile" element={<MemberProfile />} />
                <Route path="membership" element={<MemberMembership />} />
                <Route path="activities" element={<MemberActivities />} />
                <Route path="calendar" element={<MemberCalendar />} />
                <Route path="rehearsals" element={<MemberRehearsals />} />
                <Route path="roles" element={<MemberRoles />} />
                <Route path="auditions" element={<MemberAuditions />} />
                <Route path="volunteer" element={<MemberVolunteer />} />
                <Route path="workshops" element={<MemberWorkshops />} />
                <Route path="announcements" element={<MemberAnnouncements />} />
                <Route path="directory" element={<MemberDirectory />} />
                <Route path="resources" element={<MemberResources categories={["resource", "minutes", "archive"]} title="Resources & minutes" description="Internal resources, authorized meeting minutes and archives." />} />
                <Route path="documents" element={<MemberResources categories={["document"]} title="Documents" description="Forms and official documents for members." />} />
                <Route path="gallery" element={<MemberGallery />} />
                <Route path="feedback" element={<MemberFeedback />} />
                <Route path="settings" element={<MemberSettings />} />
                <Route path="*" element={<Navigate to="dashboard" replace />} />
              </Route>

              {/* Admin portal — every module is permission-gated (and enforced again by RLS) */}
              <Route path="/admin" element={<RequirePortal kind="admin"><PortalLayout kind="admin" /></RequirePortal>}>
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="members" element={guarded("members.view", <MembersAdmin />)} />
                <Route path="applications" element={guarded("applications.view", <ApplicationsAdmin />)} />
                <Route path="roles" element={guarded("roles.view", <RolesAdmin />)} />
                <Route path="permissions" element={guarded("permissions.view", <PermissionsAdmin />)} />
                <Route path="theater" element={guarded("theater.view", <TheaterAdmin />)} />
                <Route path="films" element={guarded("films.view", <FilmsAdmin />)} />
                <Route path="events" element={guarded("events.view", <EventsAdmin />)} />
                <Route path="assignments" element={guarded("events.view", <AssignmentsAdmin />)} />
                <Route path="tickets" element={guarded("tickets.view", <TicketsAdmin />)} />
                <Route path="finance" element={guarded("finance.view", <FinanceAdmin />)} />
                <Route path="gallery" element={guarded("gallery.view", <GalleryAdmin />)} />
                <Route path="content" element={guarded("content.view", <ContentAdmin />)} />
                <Route path="announcements" element={guarded("announcements.view", <AnnouncementsAdmin />)} />
                <Route path="organization" element={guarded("organization.view", <OrganizationAdmin />)} />
                <Route path="timeline" element={guarded("timeline.view", <TimelineAdmin />)} />
                <Route path="inquiries" element={guarded("inquiries.view", <InquiriesAdmin />)} />
                <Route path="reports" element={guarded("reports.view", <Reports />)} />
                <Route path="audit-logs" element={guarded("audit.view", <AuditLogs />)} />
                <Route path="settings" element={<AdminSettings />} />
                <Route path="*" element={<Navigate to="dashboard" replace />} />
              </Route>
            </Routes>
          </Suspense>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

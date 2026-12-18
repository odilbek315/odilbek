import { Link, Route, Routes } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { AppShell } from '@/components/layout/AppShell';
import { ProtectedRoute } from '@/components/layout/ProtectedRoute';
import { LoginPage } from '@/features/auth/LoginPage';
import { RegisterPage } from '@/features/auth/RegisterPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { WebsitesListPage } from '@/features/websites/WebsitesListPage';
import { NewWebsitePage } from '@/features/websites/NewWebsitePage';
import { WebsiteGuard } from '@/features/websites/WebsiteGuard';
import { WebsiteSettingsPage } from '@/features/settings/WebsiteSettingsPage';
import { ProfilePage } from '@/features/profile/ProfilePage';
import { OverviewPage } from '@/features/analytics/OverviewPage';
import { PagesPage } from '@/features/analytics/PagesPage';
import { SourcesPage } from '@/features/analytics/SourcesPage';
import { TechnologyPage } from '@/features/analytics/TechnologyPage';
import { GeographyPage } from '@/features/analytics/GeographyPage';
import { GoalsPage } from '@/features/goals/GoalsPage';
import { EmptyState } from '@/components/common/states';
import { t } from '@/i18n';

function NotFoundPage() {
  return (
    <EmptyState
      title={t('notFound.title')}
      description={t('notFound.body')}
      action={
        <Button asChild>
          <Link to="/">{t('notFound.home')}</Link>
        </Button>
      }
    />
  );
}

/**
 * Route table. The selected period lives in the URL search params (?period=…) and is carried across sub-pages.
 */
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="websites" element={<WebsitesListPage />} />
          <Route path="websites/new" element={<NewWebsitePage />} />
          <Route path="websites/:websiteId" element={<WebsiteGuard />}>
            <Route index element={<OverviewPage />} />
            <Route path="pages" element={<PagesPage />} />
            <Route path="sources" element={<SourcesPage />} />
            <Route path="technology" element={<TechnologyPage />} />
            <Route path="geography" element={<GeographyPage />} />
            <Route path="goals" element={<GoalsPage />} />
            <Route path="settings" element={<WebsiteSettingsPage />} />
          </Route>
          <Route path="profile" element={<ProfilePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}

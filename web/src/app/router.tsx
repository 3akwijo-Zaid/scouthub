import { createBrowserRouter } from 'react-router-dom'
import { UsersPage } from '@/features/admin/UsersPage'
import { RedirectIfAuthenticated, RequireAuth, RequireRole } from '@/features/auth/guards'
import { ForgotPasswordPage, LoginPage } from '@/features/auth/LoginPage'
import { ProfilePage } from '@/features/auth/ProfilePage'
import { RegisterPage } from '@/features/auth/RegisterPage'
import { HomePage } from '@/features/home/HomePage'
import { NotFoundPage } from '@/features/home/StatusPages'
import { AppLayout } from './AppLayout'

/**
 * Every feature mounts its routes here. Visitors only see "/" and the auth pages;
 * everything under RequireAuth needs a session, RequireRole narrows it further.
 */
export const router = createBrowserRouter([
  { path: '/login', element: <RedirectIfAuthenticated><LoginPage /></RedirectIfAuthenticated> },
  // no RedirectIfAuthenticated: the wizard's last step runs logged in; RegisterPage redirects by itself before that
  { path: '/register', element: <RegisterPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      {
        element: <RequireAuth />,
        children: [
          { path: 'profile', element: <ProfilePage /> },
          { path: 'dashboards', lazy: async () => ({ Component: (await import('@/features/dashboards')).DashboardsPage }) },
          { path: 'mission', lazy: async () => ({ Component: (await import('@/features/mission')).MissionPage }) },
          // loaded on demand: they bring the charts library
          { path: 'datasets', lazy: async () => ({ Component: (await import('@/features/datasets')).DatasetsPage }) },
          { path: 'datasets/:id', lazy: async () => ({ Component: (await import('@/features/datasets')).DatasetDetailPage }) },
          { path: 'twins', lazy: async () => ({ Component: (await import('@/features/twins')).TwinsPage }) },
          { path: 'talents', lazy: async () => ({ Component: (await import('@/features/talents')).TalentsPage }) },
          { path: 'players', lazy: async () => ({ Component: (await import('@/features/players')).PlayersPage }) },
          { path: 'players/:id', lazy: async () => ({ Component: (await import('@/features/players')).PlayerPage }) },
          { path: 'comparer', lazy: async () => ({ Component: (await import('@/features/compare')).ComparePage }) },
          { path: 'glossaire', lazy: async () => ({ Component: (await import('@/features/glossary')).GlossaryPage }) },
          { path: 'qualite', lazy: async () => ({ Component: (await import('@/features/insights')).InsightsPage }) },
          { path: 'shortlist', lazy: async () => ({ Component: (await import('@/features/shortlist')).ShortlistPage }) },
          { path: 'matchs', lazy: async () => ({ Component: (await import('@/features/matches')).MatchesPage }) },
          { path: 'matchs/:id', lazy: async () => ({ Component: (await import('@/features/matches')).MatchPage }) },
          { path: 'releve', lazy: async () => ({ Component: (await import('@/features/heirs')).HeirsPage }) },
          { path: 'demandes', lazy: async () => ({ Component: (await import('@/features/requests')).RequestsPage }) },
          { path: 'galaxy', lazy: async () => ({ Component: (await import('@/features/galaxy')).GalaxyPage }) },
          { path: 'copilot', lazy: async () => ({ Component: (await import('@/features/copilot/CopilotPage')).CopilotPage }) },
          {
            element: <RequireRole roles={['ADMIN']} />,
            children: [{ path: 'admin/users', element: <UsersPage /> }],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])

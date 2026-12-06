import { HashRouter, Route, Routes } from 'react-router'
import { Toaster } from '@/components/ui/sonner'
import { AppShell } from '@/app/AppShell'
import { DashboardPage } from '@/pages/DashboardPage'
import { AuditPage, NewRequestPage, RequestsPage, TasksPage, TestsPage } from '@/pages/OtherPages'
import { RequestDetailPage } from '@/pages/RequestDetailPage'
import { StoreProvider } from '@/store'

export default function App() {
  return (
    <StoreProvider>
      <HashRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<DashboardPage />} />
            <Route path="requests" element={<RequestsPage />} />
            <Route path="requests/new" element={<NewRequestPage />} />
            <Route path="requests/:id" element={<RequestDetailPage />} />
            <Route path="tasks" element={<TasksPage />} />
            <Route path="audit" element={<AuditPage />} />
            <Route path="tests" element={<TestsPage />} />
            <Route path="*" element={<DashboardPage />} />
          </Route>
        </Routes>
      </HashRouter>
      <Toaster richColors position="top-right" />
    </StoreProvider>
  )
}

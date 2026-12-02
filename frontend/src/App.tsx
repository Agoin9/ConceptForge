import { BrowserRouter, Route, Routes } from 'react-router-dom'

import { AppLayout } from '@/components/layout/AppLayout'
import { ToastProvider } from '@/components/ui/toast'
import HomePage from '@/pages/Home'
import NotFoundPage from '@/pages/NotFound'
import ProjectDetailPage from '@/pages/ProjectDetail'
import ProjectDocumentsPage from '@/pages/ProjectDocuments'
import ExperimentRunnerPage from '@/pages/ExperimentRunner'
import ProjectExperimentsPage from '@/pages/ProjectExperiments'
import ProjectKnowledgePage from '@/pages/ProjectKnowledge'
import ProjectOverviewPage from '@/pages/ProjectOverview'
import ProjectPresentationPage from '@/pages/ProjectPresentation'
import ProjectQuizzesPage from '@/pages/ProjectQuizzes'
import ProjectsPage from '@/pages/Projects'
import QuizProgressPage from '@/pages/QuizProgress'
import QuizTakePage from '@/pages/QuizTake'

/**
 * 应用路由配置：新页面放在 src/pages/，在此注册路由。
 * 项目内部的子页面（文档/实验/测验）嵌套在 /projects/:projectId 下。
 */
export default function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<HomePage />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="projects/:projectId" element={<ProjectDetailPage />}>
            <Route index element={<ProjectOverviewPage />} />
            <Route path="documents" element={<ProjectDocumentsPage />} />
            <Route path="experiments" element={<ProjectExperimentsPage />} />
            <Route path="experiments/:experimentId" element={<ExperimentRunnerPage />} />
            <Route path="knowledge" element={<ProjectKnowledgePage />} />
            <Route path="quizzes" element={<ProjectQuizzesPage />} />
            <Route path="quizzes/progress" element={<QuizProgressPage />} />
            <Route path="quizzes/:quizId" element={<QuizTakePage />} />
            <Route path="present" element={<ProjectPresentationPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  )
}

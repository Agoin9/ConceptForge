import { BrowserRouter, Route, Routes } from 'react-router-dom'

import { AppLayout } from '@/components/layout/AppLayout'
import { ToastProvider } from '@/components/ui/toast'
import ExperimentComparePage from '@/pages/ExperimentCompare'
import ExperimentRecordsPage from '@/pages/ExperimentRecords'
import GeneratePage from '@/pages/Generate'
import GraphPage from '@/pages/Graph'
import HelpPage from '@/pages/Help'
import HomePage from '@/pages/Home'
import InsightsPage from '@/pages/Insights'
import LibraryPage from '@/pages/Library'
import ParsePage from '@/pages/Parse'
import ProjectComparisonPage from '@/pages/ProjectComparison'
import RecommendPage from '@/pages/Recommend'
import ReportPage from '@/pages/Report'
import SettingsPage from '@/pages/Settings'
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
          <Route path="library" element={<LibraryPage />} />
          <Route path="parse" element={<ParsePage />} />
          <Route path="graph" element={<GraphPage />} />
          <Route path="generate" element={<GeneratePage />} />
          <Route path="records" element={<ExperimentRecordsPage />} />
          <Route path="compare" element={<ExperimentComparePage />} />
          <Route path="insights" element={<InsightsPage />} />
          <Route path="recommend" element={<RecommendPage />} />
          <Route path="report" element={<ReportPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="help" element={<HelpPage />} />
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
            <Route path="comparison" element={<ProjectComparisonPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  )
}

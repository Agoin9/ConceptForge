import { BrowserRouter, Route, Routes } from 'react-router-dom'

import Home from '@/pages/Home'

/**
 * 应用路由配置：新页面放在 src/pages/，在此注册路由。
 */
export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
      </Routes>
    </BrowserRouter>
  )
}

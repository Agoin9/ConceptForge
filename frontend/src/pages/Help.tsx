import { HelpCircle } from 'lucide-react'

import { PageHeader } from '@/components/common/PageHeader'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const FLOW_STEPS = [
  { title: '1. 创建项目', content: '工作台或「我的项目」页点击「新建项目」，填写名称创建科研项目。' },
  { title: '2. 上传论文', content: '进入项目 →「论文文档」，拖拽上传文本版 PDF（扫描件请先 OCR），等待解析成功自动拆分章节。' },
  { title: '3. 提取知识图谱', content: '「知识图谱」页点击「提取概念」，AI 提取六类知识要素与关系，全部带原文页码依据。' },
  { title: '4. 生成交互式实验', content: '「实验」页：先做可行性分析 → 生成实验 → 确认参数范围 → 创建。生成后自动进入验证中心评级（L1-L4）。' },
  { title: '5. 运行与对比实验', content: '打开实验调整参数实时重算；保存多条运行记录，在「实验对比分析」页多组对比曲线叠加。' },
  { title: '6. 评测与讲解', content: '「测验」页生成五题型测验并查看错因诊断；「讲解」页生成八段式脚本进行组会演示并导出 Markdown。' },
]

const FAQ = [
  { q: '上传 PDF 解析失败怎么办？', a: '确认是文本版 PDF（可选中文字）。扫描件/图片型 PDF 请先 OCR 转文本版。' },
  { q: '页面提示「降级生成」是什么意思？', a: 'DeepSeek API 未配置或调用失败时，系统自动使用规则/模板版本，功能完整可用。配置 backend/.env 中的 DEEPSEEK_API_KEY 并重启后端即可获得完整 AI 效果。' },
  { q: 'UES 实验的 logic 怎么写？', a: '受限 Python 语法：算术（幂用 **）、比较、赋值、if/while；可用 abs/min/max/sqrt/exp/log/sin/mean/linspace/append 等白名单函数；列表追加用 append(seq, item)；禁止属性访问/import/def/try。' },
  { q: '真实性等级 L1-L4 如何评定？', a: '验证中心实际执行测试用例后评定：L1 原理可视化 → L2 可执行模拟（测试全过）→ L3 方法实现验证（计算逻辑可溯源到原文）→ L4 论文结果复现（测试期望值出自原文证据）。' },
  { q: '新建项目提示用户不存在？', a: '后端首次启动自动播种 demo 用户（id=1）。若被删除，删除 backend/conceptforge.db 重启后端即可重建。' },
]

/** 使用帮助：核心流程指南 + UES 语法 + FAQ。 */
export default function HelpPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="使用帮助" description="核心流程指南与常见问题" />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <HelpCircle className="h-4 w-4" />
            论文 → 交互式实验：六步闭环
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {FLOW_STEPS.map((step) => (
            <div key={step.title} className="rounded-md bg-accent/40 px-3 py-2">
              <p className="text-sm font-medium">{step.title}</p>
              <p className="mt-0.5 text-sm leading-5 text-muted-foreground">{step.content}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">常见问题</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {FAQ.map((item) => (
            <div key={item.q}>
              <p className="text-sm font-medium">{item.q}</p>
              <p className="mt-0.5 text-sm leading-5 text-muted-foreground">{item.a}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

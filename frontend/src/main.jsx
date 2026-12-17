import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// 设置 dayjs 中文语言（Ant Design DatePicker 依赖于 dayjs 的 locale）
import dayjs from 'dayjs'
import 'dayjs/locale/zh-cn'
dayjs.locale('zh-cn')
// antd 的 zh_CN locale 中 DatePicker.lang.locale = 'zh_CN'（大写+下划线）
// 而 dayjs 的 locale 文件名是 'zh-cn'（小写+连字符），需要注册别名
if (dayjs.Ls) {
  dayjs.Ls['zh_CN'] = dayjs.Ls['zh-cn']
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

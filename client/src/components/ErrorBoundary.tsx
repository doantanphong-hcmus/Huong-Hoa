import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  error: Error | null
}

/** Catches unexpected runtime errors so pages fail visibly instead of rendering a blank screen. */
export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught UI error:', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <main
        role="alert"
        style={{
          maxWidth: 640,
          margin: '64px auto',
          padding: '28px 32px',
          borderRadius: 14,
          border: '1px solid #c99538',
          background: '#fffaf0',
          color: '#2d3f22',
          boxShadow: '0 12px 30px rgba(45, 36, 18, 0.12)',
          fontFamily: '"Be Vietnam Pro", Arial, sans-serif',
        }}
      >
        <h1 style={{ margin: '0 0 10px', fontFamily: '"Lora", Georgia, serif', fontSize: 26, color: '#6f160f' }}>
          Đã có lỗi hiển thị trang
        </h1>
        <p style={{ margin: '0 0 14px', lineHeight: 1.55 }}>
          Ứng dụng vừa gặp lỗi không mong muốn khi dựng giao diện. Vui lòng thử tải lại trang hoặc quay về trang chủ.
        </p>
        <pre
          style={{
            margin: '0 0 18px',
            padding: 12,
            borderRadius: 8,
            background: '#f5ecda',
            fontSize: 13,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {this.state.error.message}
        </pre>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              height: 40,
              padding: '0 18px',
              borderRadius: 8,
              border: '1px solid #3b512a',
              background: '#3b512a',
              color: '#fffaf0',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Tải lại trang
          </button>
          <button
            type="button"
            onClick={() => {
              this.setState({ error: null })
              window.location.assign('/dashboard')
            }}
            style={{
              height: 40,
              padding: '0 18px',
              borderRadius: 8,
              border: '1px solid #3b512a',
              background: 'transparent',
              color: '#3b512a',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Về trang chủ
          </button>
        </div>
      </main>
    )
  }
}

<template>
  <!-- 登录卡片容器 -->
  <div class="login-page min-h-screen flex items-center justify-center p-2 sm:p-3 md:p-4">
    <!-- 登录卡片容器 -->
    <div
      class="w-full sm:max-w-sm md:max-w-md mx-auto backdrop-blur-sm transition-all duration-300"
    >
      <!-- 主要登录卡片 -->
      <el-card
        class="border-0 overflow-hidden transition-all duration-300"
        :body-style="{ padding: '0px' }"
        shadow="hover"
      >
        <!-- 头部Logo区域 -->
        <div
          class="login-logo-area px-5 sm:px-6 pt-5 sm:pt-6 pb-3 flex justify-center items-center"
        >
          <div
            class="w-24 h-24 sm:w-28 sm:h-28 md:w-32 md:h-32 flex items-center justify-center transition-all duration-300"
          >
            <img
              src="@/assets/image/logo.webp"
              alt="Logo"
              width="384"
              height="384"
              decoding="async"
              fetchpriority="high"
              class="w-full h-full object-contain"
            />
          </div>
        </div>

        <!-- 表单区域 -->
        <div class="px-5 sm:px-6 pb-5 sm:pb-6">
          <h2
            class="text-2xl sm:text-2xl font-bold text-center mb-4 sm:mb-5 transition-all duration-300"
          >
            欢迎回来
          </h2>

          <!-- 用户名输入 -->
          <div class="mb-4 sm:mb-5">
            <label class="block text-base sm:text-base font-medium mb-1">用户名</label>
            <el-input
              v-model="form.username"
              placeholder="请输入用户名"
              size="large"
              class="custom-input"
              :class="{ 'responsive-input': true }"
            >
              <template #prefix>
                <el-icon>
                  <User />
                </el-icon>
              </template>
            </el-input>
          </div>

          <!-- 密码输入 -->
          <div class="mb-5 sm:mb-6">
            <label class="block text-base sm:text-base font-medium mb-1">密码</label>
            <el-input
              v-model="form.password"
              type="password"
              placeholder="请输入密码"
              size="large"
              class="custom-input"
              :class="{ 'responsive-input': true }"
              show-password
            >
              <template #prefix>
                <el-icon>
                  <Lock />
                </el-icon>
              </template>
            </el-input>
          </div>

          <!-- 按钮区域 -->
          <div class="flex flex-col sm:flex-row gap-3 sm:gap-4 mb-5 sm:mb-6">
            <el-button
              type="warning"
              size="large"
              class="flex-1 text-base! py-3! px-4!"
              :class="{ 'responsive-button': true }"
              @click="handleConfig"
              :loading="loading"
            >
              连接配置
            </el-button>
            <el-button
              type="primary"
              size="large"
              class="flex-1 text-base! py-3! px-4!"
              :class="{ 'responsive-button': true }"
              @click="handleLogin"
              :loading="loading"
              :disabled="lockRemaining > 0"
            >
              {{ lockRemaining > 0 ? `请稍后再试（${lockRemaining}s）` : '登录' }}
            </el-button>
          </div>

          <!-- 忘记密码链接 -->
          <div class="text-center">
            <el-link
              type="primary"
              underline="never"
              class="text-base! sm:text-lg!"
              @click="handleForgotPassword"
            >
              忘记密码？
            </el-link>
          </div>
        </div>
      </el-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { EP } from '@/utils/endpoints'
import { isTransportError } from '@/utils/api-result'
import qs from 'qs'
import { ref, inject, onBeforeUnmount } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { User, Lock } from '@element-plus/icons-vue'
import { message } from '@/utils/message'
import {
  getCookie,
  clearCookie,
  setCookie,
  TOKEN_COOKIE_DAYS,
  postRequest,
} from '@/utils/api'

const prefix = inject<string>('prefix')
const router = useRouter()
const route = useRoute()

// 表单数据
const form = ref({
  username: '',
  password: '',
})

const loading = ref(false)

// 996 表示服务端按 IP 锁定了登录（默认 10 分钟）。前端不知道剩余时长，
// 先锁 60 秒再让用户重试，仍锁定就继续等，避免连点反复撞锁。
const LOCK_RETRY_SECONDS = 60
const lockRemaining = ref(0)
let lockTimer: ReturnType<typeof setInterval> | null = null

const startLockCountdown = () => {
  if (lockTimer) clearInterval(lockTimer)
  lockRemaining.value = LOCK_RETRY_SECONDS
  lockTimer = setInterval(() => {
    lockRemaining.value -= 1
    if (lockRemaining.value <= 0 && lockTimer) {
      clearInterval(lockTimer)
      lockTimer = null
    }
  }, 1000)
}

// 连接配置
const handleConfig = () => {
  router.push('/myapi')
}

// 登录失败：996 锁定 / 998 未配置 / 其余按后端文案
const showLoginFailure = (error: unknown) => {
  const failure = error as { code?: number; message?: string }
  if (failure?.code === 996) {
    startLockCountdown()
    message.warning({
      message: `登录失败次数过多，已暂时锁定，请约 10 分钟后再试（按钮 ${LOCK_RETRY_SECONDS}s 后可再点）`,
      duration: 5000,
      showClose: true,
    })
    return
  }
  if (failure?.code === 998) {
    message.error({
      message: '服务端配置文件里没有设置用户名或密码，请联系管理员',
      duration: 4000,
      showClose: true,
    })
    return
  }
  // 网络/HTTP 层错误拦截器已经提示过，这里不再重复
  if (isTransportError(error)) return
  message.error({
    message: '登录失败：' + (failure?.message || '账号或密码错误'),
    duration: 2000,
    showClose: true,
  })
}

// 登录
const handleLogin = async () => {
  if (lockRemaining.value > 0) return
  try {
    if (!form.value.username || !form.value.password) {
      message.error('请输入用户名和密码')
      return
    }
    message.info('正在登录，请稍候...')
    loading.value = true
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response: any = await postRequest(
      `${prefix}${EP.login}`,
      qs.stringify({
        username: form.value.username,
        password: form.value.password,
      }),
    )
    const tokenInfo = response.data?.data
    if (response.data.warning) {
      message.warning(response.data.warning ?? response.data.info)
    } else if (!tokenInfo?.access_token) {
      message.error('登录响应缺少 token，请联系管理员检查后端版本')
    } else {
      window.sessionStorage.setItem('isAuthenticated', 'true')
      message.success({
        message: response.data.info,
        duration: 1500,
        showClose: true,
      })
      const tokenStr = `${tokenInfo.token_type || 'bearer'} ${tokenInfo.access_token}`
      if (getCookie('tokenStr')) {
        clearCookie('tokenStr')
      }
      setCookie('tokenStr', tokenStr, TOKEN_COOKIE_DAYS)
      const redirect = route.query.redirect as string
      router.replace(redirect && redirect !== '/' ? redirect : '/home')
    }
  } catch (error) {
    console.error('登录失败:', error)
    showLoginFailure(error)
  } finally {
    loading.value = false
  }
}

onBeforeUnmount(() => {
  if (lockTimer) clearInterval(lockTimer)
})

// 忘记密码
const handleForgotPassword = () => {
  message.warning('请联系管理员后台查看密码~')
}
</script>

<style scoped>
.login-page {
  background: var(--bg-color);
}

.login-logo-area {
  background: color-mix(in srgb, var(--el-bg-color) 80%, transparent);
}

/* 自定义Element Plus组件样式 */
:deep(.el-card) {
  --el-card-border-color: var(--el-border-color-light);
  background-color: color-mix(in srgb, var(--el-bg-color) 94%, transparent);
  backdrop-filter: blur(12px);
}

:deep(.el-card__body) {
  padding: 0;
}

/* 输入框自定义样式 */
.custom-input :deep(.el-input__wrapper) {
  background-color: var(--el-bg-color);
  backdrop-filter: blur(6px);
  border: 1px solid var(--el-border-color-light);
  border-radius: 14px;
  box-shadow: var(--el-box-shadow-lighter);
  padding: 0 14px;
  min-height: 48px;
  transition: all 0.2s ease;
}

.custom-input :deep(.el-input__wrapper:hover) {
  border-color: var(--el-color-primary-light-5);
  box-shadow:
    0 0 0 1px var(--el-color-primary-light-8),
    var(--el-box-shadow-lighter);
}

.custom-input :deep(.el-input__wrapper.is-focus) {
  border-color: var(--el-color-primary);
  box-shadow:
    0 0 0 2px var(--el-color-primary-light-8),
    var(--el-box-shadow-light);
}

.custom-input :deep(.el-input__inner) {
  font-size: 16px;
  height: 46px;
  color: var(--el-text-color-primary);
  line-height: 46px;
}

.custom-input :deep(.el-input__inner::placeholder) {
  color: var(--el-text-color-placeholder);
}

.custom-input :deep(.el-input__prefix) {
  color: var(--el-color-primary);
  font-size: 18px;
  margin-right: 10px;
  display: flex;
  align-items: center;
}

.custom-input :deep(.el-input__suffix) {
  color: var(--el-text-color-placeholder);
}

/* 响应式输入框 */
@media (min-width: 640px) {
  .responsive-input :deep(.el-input__inner) {
    font-size: 17px;
    height: 48px;
    line-height: 48px;
  }

  .custom-input :deep(.el-input__wrapper) {
    min-height: 50px;
  }
}

/* 按钮自定义样式 */
.responsive-button :deep(.el-button) {
  border: none;
  transition: all 0.2s ease;
  font-weight: 700;
  letter-spacing: 0.2px;
  min-height: 48px;
  padding: 0 18px;
}

.responsive-button :deep(.el-button--primary) {
  background: linear-gradient(135deg, var(--el-color-primary), var(--primary-color-light));
}

.responsive-button :deep(.el-button--primary:hover) {
  background: linear-gradient(135deg, var(--primary-color-light), var(--el-color-primary));
  transform: translateY(-2px);
  box-shadow: var(--el-box-shadow-light);
}

.responsive-button :deep(.el-button--warning) {
  background: var(--el-color-warning);
  --el-button-text-color: white;
}

.responsive-button :deep(.el-button--warning:hover) {
  filter: brightness(0.92);
  transform: translateY(-2px);
  box-shadow: var(--el-box-shadow-light);
}

/* 标题、标签、链接样式 */
h2 {
  font-size: 2rem;
  line-height: 1.1;
}

label {
  color: var(--el-text-color-regular);
  font-size: 0.95rem;
  font-weight: 600;
  transition: all 0.2s;
}

:deep(.el-link) {
  font-size: 1rem;
  color: var(--el-color-primary);
  transition: all 0.2s;
}

:deep(.el-link:hover) {
  color: var(--el-color-primary-light-3);
}

@media (min-width: 640px) {
  h2 {
    font-size: 2.2rem;
  }

  :deep(.el-link) {
    font-size: 1rem;
  }
}
</style>

<template>
  <div
    class="min-h-screen flex items-center justify-center p-2 sm:p-3 md:p-4 relative overflow-hidden"
    :style="{ background: 'var(--bg-color)' }"
  >
    <!-- 二次元云朵背景 -->
    <div class="absolute inset-0 pointer-events-none overflow-hidden">
      <div
        class="absolute top-10 left-10 w-32 h-16 rounded-full opacity-20"
        :style="{ backgroundColor: 'var(--bg-color-secondary)' }"
      ></div>
      <div
        class="absolute top-20 right-20 w-40 h-20 rounded-full opacity-20"
        :style="{ backgroundColor: 'var(--bg-color-secondary)' }"
      ></div>
      <div
        class="absolute bottom-10 left-1/4 w-48 h-24 rounded-full opacity-20"
        :style="{ backgroundColor: 'var(--bg-color-secondary)' }"
      ></div>
    </div>

    <!-- 二次元装饰元素 -->
    <div class="absolute bottom-0 left-0 w-32 h-32 opacity-20">
      <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
        <path
          :fill="'var(--el-fill-color-lighter)'"
          d="M42.4,-59.4C53.2,-50.2,59.4,-35.2,63.2,-19.5C67,-3.8,68.4,12.6,62.1,25.3C55.8,38,41.8,47,26.1,58.1C10.4,69.2,-7,82.4,-21.9,79.8C-36.8,77.2,-49.2,58.8,-58.4,40.1C-67.6,21.4,-73.6,2.5,-70.3,-14.9C-67,-32.3,-54.4,-48.2,-39.6,-56.7C-24.9,-65.2,-7.9,-66.3,7.6,-74.9C23.1,-83.5,46.2,-99.6,42.4,-59.4Z"
          transform="translate(100 100)"
        />
      </svg>
    </div>

    <!-- 主容器 -->
    <div
      class="w-full max-w-3xl backdrop-blur-sm rounded-xl shadow-xl overflow-hidden transition-all duration-300 relative"
      :style="{
        backgroundColor: 'var(--bg-color-secondary)',
        border: '2px solid var(--el-border-color)',
      }"
    >
      <!-- 顶部装饰条 -->
      <div
        class="h-2"
        :style="{
          background:
            'linear-gradient(to right, var(--el-color-primary), var(--el-color-primary-light-3))',
        }"
      ></div>

      <!-- 二次元角色装饰 -->
      <div class="absolute -top-16 -right-16 w-32 h-32 opacity-70">
        <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
          <path
            :fill="'var(--el-color-primary-light-3)'"
            d="M44.9,-65.2C56.6,-58.3,63.8,-43.9,68.2,-29.5C72.6,-15.1,74.3,-0.7,69.4,10.3C64.5,21.3,53.1,29.9,41.2,40.7C29.3,51.5,16.6,64.5,1.1,63.2C-14.4,61.9,-30.6,46.3,-42.1,31.9C-53.6,17.5,-60.3,4.3,-61.3,-11.1C-62.3,-26.5,-57.6,-44.1,-45.3,-50.9C-33,-57.7,-13.2,-53.7,4.6,-58.8C22.3,-63.9,44.6,-78.1,44.9,-65.2Z"
            transform="translate(100 100)"
          />
        </svg>
      </div>

      <div class="p-4 sm:p-5">
        <div class="relative mb-6">
          <h1
            class="text-xl sm:text-2xl font-bold text-center tracking-wide"
            :style="{
              color: 'var(--el-color-primary)',
              textShadow: '2px 2px 4px var(--el-color-primary-light-9)',
            }"
          >
            API 地址设置
          </h1>
          <div
            class="absolute -bottom-2 left-1/2 transform -translate-x-1/2 w-24 h-1 rounded-full"
            :style="{ backgroundColor: 'var(--el-color-primary-light-3)' }"
          ></div>
          <div
            class="absolute -bottom-4 left-1/2 transform -translate-x-1/2 w-16 h-1 rounded-full"
            :style="{ backgroundColor: 'var(--el-color-primary-light-9)' }"
          ></div>
        </div>

        <div class="space-y-6">
          <div class="flex items-center justify-between gap-3">
            <div
              class="text-base sm:text-lg font-semibold transition-all duration-500 ease-in-out relative inline-block"
              :class="{ 'translate-x-2': rightShow }"
              :style="{ color: 'var(--el-color-primary)' }"
            >
              <span class="relative z-10">服务器地址</span>
              <span
                class="absolute -bottom-1 left-0 w-full h-1 rounded-full z-0"
                :style="{ backgroundColor: 'var(--el-color-primary-light-9)' }"
              ></span>
            </div>
            <div
              class="flex items-center gap-2 rounded-full px-3 py-1 text-sm shadow-sm"
              :style="{
                backgroundColor: 'var(--el-fill-color-light)',
                color: 'var(--el-text-color-secondary)',
              }"
            >
              <span
                class="w-2 h-2 rounded-full"
                :class="
                  testing === 1 ? 'bg-emerald-500' : testing === 0 ? 'bg-rose-500' : 'bg-sky-400'
                "
              ></span>
              <span>{{
                testing === 1
                  ? '连接正常'
                  : testing === 0
                    ? '连接异常'
                    : testing === 2
                      ? '检测中'
                      : '未检测'
              }}</span>
            </div>
          </div>

          <div class="relative">
            <div
              class="relative flex items-center rounded-2xl border-2 px-2 py-2 shadow-sm transition-all duration-300"
              :style="{
                backgroundColor: 'var(--bg-color-secondary)',
                borderColor: 'var(--el-border-color)',
              }"
            >
              <span
                class="ml-3 mr-2 text-sm font-medium whitespace-nowrap"
                :style="{ color: 'var(--el-color-primary)' }"
                >地址</span
              >
              <input
                v-model.trim="apiUrl"
                @focus="inpOnfocus"
                @blur="inpOnBlur"
                type="text"
                placeholder="请输入服务器地址，如 http://127.0.0.1:20000"
                spellcheck="false"
                class="w-full border-0 bg-transparent px-2 py-2.5 text-sm sm:text-base outline-none transition-all duration-300"
                :style="{
                  color: 'var(--el-text-color-primary)',
                }"
              />
              <div
                class="mr-2 flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
                :style="{
                  backgroundColor: 'var(--el-fill-color-light)',
                  color: 'var(--el-color-primary)',
                }"
              >
                <span v-if="testing === 1" class="mr-1">
                  <el-icon class="text-sm">
                    <CircleCheck />
                  </el-icon>
                </span>
                <span v-else-if="testing === 0" class="mr-1">
                  <el-icon class="text-sm">
                    <CircleClose />
                  </el-icon>
                </span>
                <span v-else-if="testing === 2" class="mr-1">
                  <el-icon class="text-sm border-t-transparent animate-spin">
                    <Loading />
                  </el-icon>
                </span>
                <span>连接</span>
              </div>
            </div>
            <div
              class="absolute -bottom-2 -right-2 w-4 h-4 rounded-full"
              :style="{ backgroundColor: 'var(--el-color-primary)' }"
            ></div>
          </div>

          <div
            class="rounded-xl p-3 border shadow-inner relative overflow-hidden"
            :style="{
              backgroundColor: 'var(--el-fill-color-light)',
              borderColor: 'var(--el-border-color)',
            }"
          >
            <div
              class="absolute -top-4 -right-4 w-16 h-16 rounded-full opacity-30"
              :style="{ backgroundColor: 'var(--el-color-primary-light-9)' }"
            ></div>
            <h3
              class="font-semibold mb-2 flex items-center text-base sm:text-lg"
              :style="{ color: 'var(--el-color-primary)' }"
            >
              <svg
                class="w-5 h-5 mr-2"
                fill="currentColor"
                viewBox="0 0 20 20"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  fill-rule="evenodd"
                  d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2h-1V9z"
                  clip-rule="evenodd"
                ></path>
              </svg>
              注意事项：
            </h3>
            <ul class="text-sm space-y-1.5" :style="{ color: 'var(--el-text-color-primary)' }">
              <li class="flex items-start">
                <span class="mr-2 font-bold" :style="{ color: 'var(--el-color-primary)' }">①</span>
                <span>开发环境中修改api地址一样生效，即覆盖代理服务器的转发</span>
              </li>
              <li class="flex items-start">
                <span class="mr-2 font-bold" :style="{ color: 'var(--el-color-primary)' }">②</span>
                <span>
                  如果生产环境部署的资源和本体<ins
                    class="no-underline font-bold"
                    :style="{ color: 'var(--el-color-primary)' }"
                    >不在</ins
                  >
                  同一个机器上，则输入你的服务器接口地址以及ATRI的端口。最后记得修改防火墙设置哦
                </span>
              </li>
            </ul>
          </div>

          <div class="flex flex-col sm:flex-row gap-3 pt-1">
            <el-button
              type="default"
              icon="back2"
              @click="goBack"
              class="flex-1 h-10 text-sm sm:text-base"
            >
              返回
            </el-button>
            <el-button
              type="primary"
              icon="edit"
              @click="changeUrl"
              class="flex-1 h-10 text-sm sm:text-base"
              ref="myapi"
            >
              修改
            </el-button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { ref, inject } from 'vue'
import { useRouter } from 'vue-router'
import { getBaseApiUrl, setBaseApiUrl } from '@/utils/api'
import { confirmDestructiveAction } from '@/utils/confirm'
import { EP } from '@/utils/endpoints'
import { message } from '@/utils/message'
import { useRouteStore } from '@/stores/route'
import { getRequest } from '@/utils/api'
import { Loading, CircleCheck, CircleClose } from '@element-plus/icons-vue'

const router = useRouter()
const routeStore = useRouteStore()
const apiUrl = ref(getBaseApiUrl())
const prefix = inject<string>('prefix', '')
const rightShow = ref(false)
const fromPageName = ref(routeStore.fromName)
const fromPage = ref(routeStore.fromPath)
const clickEffect = ref(false)
const testing = ref<number>(3) // 0:失败 1:成功 2:测试中 3:未测试
const lastTestTime = ref(0)

function normalizeApiUrl(input: string): string {
  const trimmedValue = (input || '').trim()

  if (!trimmedValue) {
    return 'http://localhost'
  }

  const withoutTrailingSlash = trimmedValue.replace(/[\\/]+$/, '')
  const withProtocol = /^https?:\/\//i.test(withoutTrailingSlash)
    ? withoutTrailingSlash
    : `http://${withoutTrailingSlash}`

  try {
    const parsedUrl = new URL(withProtocol)
    return `${parsedUrl.protocol}//${parsedUrl.host}`
  } catch {
    return withProtocol
  }
}

function goBack() {
  if (fromPageName.value) {
    router.replace(fromPage.value)
  } else {
    router.replace('/')
  }
}

async function changeUrl() {
  const normalizedUrl = normalizeApiUrl(apiUrl.value)
  if (normalizedUrl === getBaseApiUrl()) {
    message.info('API 地址没有变化')
    return
  }
  const confirmed = await confirmDestructiveAction({
    title: '修改 API 地址',
    target: normalizedUrl,
    impact: '将切换后端连接并跳转到登录页；未保存的页面状态会丢失',
    confirmText: '修改并跳转',
  })
  if (!confirmed) return

  setTimeout(() => {
    clickEffect.value = false
    apiUrl.value = normalizedUrl
    setBaseApiUrl(normalizedUrl)
    message.success('修改地址成功！')
    if (fromPageName.value == 'Configure') {
      goBack()
    } else {
      router.replace('/')
    }
  }, 600)
}

function inpOnfocus() {
  clickEffect.value = true
}
async function inpOnBlur() {
  clickEffect.value = false
  // 在失去焦点时测试连接
  await testConnection()
}
async function testConnection() {
  // 防止频繁测试，设置最小间隔为 2 秒
  const now = Date.now()
  if (now - lastTestTime.value < 2000) {
    return
  }
  if (!apiUrl.value) {
    return
  }
  lastTestTime.value = now

  if (!apiUrl.value) {
    testing.value = 3 // 未测试
    return
  }

  testing.value = 2 // 测试中
  try {
    const testUrl = `${normalizeApiUrl(apiUrl.value)}${prefix}${EP.ping}`
    const resp = await getRequest(testUrl)
    if (resp.data.suc) {
      message.success('连接成功！')
      testing.value = 1
    } else {
      message.error('连接失败：服务器响应异常')
      testing.value = 0
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (error: any) {
    message.error(`连接失败：${error.message || '未知错误'}`)
    testing.value = 0
  }
}
</script>

<style>
/* 装饰字体：不引入外部字体源（Google Fonts 在大陆网络不可达，见
   command/CommandLeftInfo.vue 同类处理）；本地装有则自动生效 */

.font-comic {
  font-family: 'Comic Neue', cursive;
}

/* 按钮点击动画 */
button:active {
  transform: scale(0.98);
}

/* 输入框聚焦动画 */
input:focus {
  box-shadow: 0 0 0 3px var(--el-color-primary-light-9);
}

/* 带 http 前缀的输入框样式 */
.with-http-prefix {
  padding-left: 56px !important;
}
</style>

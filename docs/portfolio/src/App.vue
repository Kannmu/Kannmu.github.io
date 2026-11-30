<script setup>
import BackgroundNoise from './components/layout/BackgroundNoise.vue'
import HeroSection from './components/sections/HeroSection.vue'
import ResearchSection from './components/sections/ResearchSection.vue'
import ExperienceSection from './components/sections/ExperienceSection.vue'
import PublicationsSection from './components/sections/PublicationsSection.vue'
import FooterSection from './components/sections/FooterSection.vue'
import { setLanguage, zh } from './data/locale'
</script>

<template>
  <BackgroundNoise />

  <main class="shell">
    <nav class="demo-nav" :aria-label="zh ? '作品集选项' : 'Portfolio options'">
      <a :href="zh ? '/zh/Portfolio/' : '/Portfolio/'">{{ zh ? '完整作品集' : 'Full portfolio' }}</a>
      <a :href="zh ? '/zh/about/#publications' : '/about/#publications'">{{ zh ? '全部论文' : 'All publications' }}</a>
      <button type="button" :lang="zh ? 'en' : 'zh-CN'" @click="setLanguage(zh ? 'en' : 'zh-CN')">
        {{ zh ? 'English' : '简体中文' }}
      </button>
    </nav>
    <HeroSection />
    <ResearchSection />
    <ExperienceSection />
    <PublicationsSection />
    <FooterSection />
  </main>
</template>

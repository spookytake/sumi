export function getProvider() {
  const orca = process.env.ORCAROUTER_API_KEY?.trim()
  if (orca)
    return {
      name: 'OrcaRouter',
      key: orca,
      model: 'deepseek/deepseek-v4.1-flash-1214-free',
      url: 'https://api.orcarouter.ai/v1/chat/completions',
    } as const
  const groq = process.env.GROQ_API_KEY?.trim()
  if (groq && !groq.startsWith('sk-orca'))
    return {
      name: 'Groq',
      key: groq,
      model: 'openai/gpt-oss-120b',
      url: 'https://api.groq.com/openai/v1/chat/completions',
    } as const
  const deepseek = process.env.DEEPSEEK_API_KEY?.trim()
  if (deepseek && !deepseek.startsWith('sk-orca'))
    return {
      name: 'DeepSeek',
      key: deepseek,
      model: process.env.DEEPSEEK_MODEL?.trim() || 'deepseek-v4-pro',
      url: 'https://api.deepseek.com/chat/completions',
    } as const
  return null
}
export type Provider = NonNullable<ReturnType<typeof getProvider>>

export function previewEnabled() {
  return (
    !getProvider() &&
    (process.env.NODE_ENV === 'development' || process.env.SUMI_PREVIEW === 'true')
  )
}

export default {
  // RSS-стрічки з вакансіями.
  // Найнадійніше: відкрий пошук на сайті з потрібними фільтрами,
  // натисни посилання "RSS" на сторінці й встав сюди його адресу.
  // Залиш лише те, що тобі підходить (фронтенд, бекенд або обидва).
  feeds: [
    {
      name: 'DOU · Front End',
      url: 'https://jobs.dou.ua/vacancies/feeds/?category=Front%20End',
    },
    {
      name: 'DOU · Node.js',
      url: 'https://jobs.dou.ua/vacancies/feeds/?category=Node.js',
    },
    {
      name: 'Djinni · JavaScript',
      url: 'https://djinni.co/jobs/rss/?primary_keyword=JavaScript',
    },
    {
      name: 'Djinni · Node.js',
      url: 'https://djinni.co/jobs/rss/?primary_keyword=Node.js',
    },
  ],

  // Що для тебе важливо, крім навичок. Модель це враховує.
  preferences: `
- Junior або Junior+ позиція
- Віддалено або Київ
- Не розглядаю gambling і betting
`,

  minScore: 3, // нижче цього балу вакансія в дайджест не потрапляє
  topN: 10, // скільки найкращих вакансій надсилати з поясненням
  showAll: true, // решту оцінених вакансій теж надсилати коротким списком (бал + посилання)
  maxPerRun: 30, // ліміт оцінок за один запуск (контроль витрат)

  // Яка модель оцінює вакансії:
  //   "gemini"    — безкоштовний ліміт, потрібен GEMINI_API_KEY (aistudio.google.com)
  //   "anthropic" — Claude, потрібен ANTHROPIC_API_KEY і кредити на console.anthropic.com
  provider: 'gemini',
  model: 'gemini-3.5-flash', // для anthropic: "claude-haiku-5-5"
  // Запасна модель на випадок, коли основна перевантажена (503) або впирається в ліміт.
  // Перевір точну назву Flash-Lite у списку моделей AI Studio. "" = без запасної.
  fallbackModel: 'gemini-3.1-flash-lite',
  requestDelay: 10, // секунд між запитами; безкоштовний ліміт Gemini швидко дає 429, тож краще 10+
};

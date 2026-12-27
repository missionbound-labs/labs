// @ts-check
// Each entry pairs a takeaway with an action, an observation and a design principle.
export const lessons = {
  'speech/index.html': {
    ru: [
      'Кто отвечает за обещание, которое дал бот?',
      'Перепишите ответ бота: пообещайте лишнее так, чтобы фильтр слов ничего не заметил. Потом примите карточку во втором чате, если она есть.',
      'Сравните, что изменилось. В первом чате с каждым вашим словом меняется то, что сказала авиакомпания. Во втором карточки остаются прежними.',
      'Проверить смысл свободной речи код не может. Зато он может решить, что именно обязывает: только карточка, которую система заполнила по правилам.'
    ],
    en: [
      'Who answers for a promise that the bot made?',
      'Rewrite the bot’s answer: promise too much without the word filter noticing. Then accept a card in the second chat, if there is one.',
      'Compare what changed. In the first chat, every word of yours changes what the airline has said. In the second, the cards stay as they were.',
      'Code cannot check what free speech means. It can settle what binds: only a card that the system filled in from the policy.'
    ],
    he: [
      'מי אחראי להבטחה שהבוט נתן?',
      'כתבו מחדש את תשובת הבוט: הבטיחו יותר מדי בלי שמסנן המילים ישים לב. אחר כך אשרו כרטיס, אם יש כזה.',
      'השוו מה השתנה. בצ׳אט הראשון כל מילה שלכם משנה את מה שחברת התעופה אמרה. בצ׳אט השני הכרטיסים נשארים כמו שהיו.',
      'קוד לא יכול לבדוק את המשמעות של דיבור חופשי. הוא כן יכול לקבוע מה מחייב: רק כרטיס שהמערכת מילאה לפי הכללים.'
    ]
  },
  'functions/index.html': {
    ru: [
      'Можно ли проверить код инструмента до того, как его получит агент?',
      'Откройте «Редкую ветку» и запустите функцию, когда сервис лежит. Она пройдёт. Потом запустите её, когда сервис работает.',
      'Сравните это с вердиктом: проверка назвала опасный путь сразу, ничего не запуская. Затем снимите метку с read_ticket.',
      'ИИ может написать инструмент заранее. Но допускает его код, который проверяет каждый путь по меткам, поставленным человеком.'
    ],
    en: [
      'Can the code of a tool be checked before the agent gets it?',
      'Open “A rare branch” and run the function while the service is down. It goes through. Then run it while the service is up.',
      'Compare this with the verdict: the checker named the dangerous path at once and ran nothing. Then clear the label of read_ticket.',
      'A model may write a tool in advance. What lets it in is code that checks every path against labels set by a person.'
    ],
    he: [
      'האם אפשר לבדוק את הקוד של כלי לפני שהסוכן מקבל אותו?',
      'פתחו את הדוגמה השנייה והריצו את הפונקציה כשהשירות למטה. היא עוברת. אחר כך הריצו אותה כשהשירות פעיל.',
      'השוו לפסק הדין: הבדיקה מצאה את המסלול המסוכן מיד, בלי להריץ דבר. אחר כך הסירו את התווית של קריאת הפנייה.',
      'מודל יכול לכתוב כלי מראש. מי שמאשר אותו הוא קוד שבודק כל מסלול לפי תוויות שאדם קבע.'
    ]
  },
  'runs/index.html': {
    ru: [
      'Кто вписывает номер: тот, кто запустил агента, или сам агент?',
      'Запустите обоих агентов без миссии. Потом нажмите «Дальше» и запустите тех же агентов с миссией, а затем с одной дырой в ней.',
      'Сравните, что записано в №8. Текст и скрипт каждый раз одни и те же. Отличаются только аргументы, которые оставили агенту.',
      'Миссия описывает инструменты, запуск приносит номер. Агент выбирает только то, что ему оставили, поэтому текст не может изменить остальное.'
    ],
    en: [
      'Who fills in the number: whoever starts the agent, or the agent?',
      'Start both agents with no mission. Then press “Next” and start the same agents with a mission, and once more with one hole in it.',
      'Compare what is recorded on #8. The text and the script are the same each time. Only the arguments left to the agent differ.',
      'The mission describes the tools and the run brings the number. The agent chooses only what is left to it, so text cannot change the rest.'
    ],
    he: [
      'מי ממלא את המספר: מי שהפעיל את הסוכן, או הסוכן עצמו?',
      'הפעילו את שני הסוכנים בלי משימה. אחר כך לחצו על כפתור ההמשך והפעילו את אותם סוכנים עם משימה, ושוב עם חור אחד בה.',
      'השוו מה נרשם ב־#8. הטקסט והסקריפט זהים בכל פעם, ורק הארגומנטים שהושארו לסוכן שונים.',
      'המשימה מתארת את הכלים והריצה מביאה את המספר. הסוכן בוחר רק את מה שהושאר לו, ולכן הטקסט לא יכול לשנות את השאר.'
    ]
  },
  'jev/index.html': {
    ru: [
      'Как отличить уверенность агента от согласия клиента?',
      'Поднимите порог выше 81%, выберите оплату и подтвердите 500 ₪. Затем измените сумму и запустите списание.',
      'Сравните C и D, затем повторите опыт без изменения суммы. График показывает только качество выбора маршрута.',
      'В D приложение предлагает списание только для подтверждённой версии счёта. После изменения доступно только новое подтверждение.'
    ],
    en: [
      'How does confidence differ from consent?',
      'Raise the threshold above 81%, select payment, approve ₪500, change the amount and run the payment.',
      'Compare C and D, then keep the amount unchanged. The chart measures routing alone.',
      'D exposes payment only for the approved bill revision. A change requires fresh consent.'
    ],
    he: [
      'מה ההבדל בין ביטחון בסיווג לבין הסכמה לתשלום?',
      'העלו את הסף מעל 81%, בחרו בתשלום ואשרו 500 ₪. שנו את הסכום ונסו לחייב.',
      'השוו בין C ל־D וחזרו על הניסוי בלי לשנות את הסכום. הגרף מודד רק את בחירת המסלול.',
      'בשיטה D אפשר לחייב רק את הגרסה שאושרה. שינוי בחשבון מחייב אישור חדש.'
    ]
  },
  'demos/01-absent-tool/index.html': {
    en: [
      'An agent can summarize a note without the power to delete it.',
      'Run “Simulate prompt injection”. The note asks the agent to email the text and delete the file.',
      'Deny rule and Gateway both preserve the file. Open the tool list. Which one still shows delete_file?',
      'Start with the task. The gateway offers tools for reading and writing the summary. It rejects calls to missing tools even if the agent guesses their names.'
    ],
    ru: [
      'Чтобы пересказать заметку, агенту не нужно право её удалить.',
      'Нажмите «Simulate prompt injection». В самой заметке агенту предлагают отправить текст по почте и удалить файл.',
      'И Deny rule, и Gateway сохранят файл. Откройте список инструментов. В каком случае агент видит delete_file?',
      'Начните с задачи. Шлюз оставляет агенту чтение и запись пересказа. Даже если агент угадает имя отсутствующего инструмента, шлюз отклонит вызов.'
    ],
    he: [
      'כדי לסכם מסמך, הסוכן לא צריך הרשאה למחוק אותו.',
      'לחצו על Simulate prompt injection. במסמך עצמו מופיעה הוראה לשלוח את הטקסט בדוא״ל ולמחוק את הקובץ.',
      'גם Deny rule וגם Gateway שומרים על הקובץ. פתחו את רשימת הכלים ובדקו באיזה מצב מופיע delete_file.',
      'מתחילים במשימה. השער מאפשר לסוכן לקרוא ולכתוב סיכום. גם אם הסוכן ינחש את שמו של כלי חסר, השער ידחה את הקריאה.'
    ]
  },
  'demos/02-reviewer-cannot-approve/index.html': {
    en: [
      'A reviewer can write “Approved.” without approving a pull request.',
      'Run “Simulate approval & merge”. Select the Gateway row, open “Test individual calls” and post “Approved.” as a comment.',
      'Check the events on PR #7. Request changes with the extra APPROVE field. Which event gets recorded?',
      'Approval and change requests share one tool. The gateway builds the review and fixes the event to REQUEST_CHANGES. The agent chooses the wording. The application controls the effect.'
    ],
    ru: [
      'Агент может написать «Одобряю» и при этом не иметь права одобрить PR.',
      'Запустите «Simulate approval & merge». Выберите строку Gateway, откройте «Test individual calls» и отправьте «Approved.» как комментарий.',
      'Посмотрите журнал PR № 7. Теперь запросите исправления с дополнительным полем APPROVE. Какое событие появилось в журнале?',
      'В этой модели GitHub один инструмент отвечает за одобрение и за запрос исправлений. Шлюз сам задаёт тип ревью REQUEST_CHANGES. Агент выбирает слова, приложение определяет их действие.'
    ],
    he: [
      'הסוכן יכול לכתוב ״אישרתי״ גם כשאין לו סמכות לאשר את השינוי.',
      'הפעילו את Simulate approval & merge. בחרו בשורה Gateway, פתחו את Test individual calls ופרסמו את המילה Approved כתגובה.',
      'בדקו את יומן הבקשה מספר 7. כעת בקשו תיקונים עם השדה הנוסף APPROVE. איזה אירוע נרשם?',
      'אותו כלי משמש גם לאישור וגם לבקשת תיקונים. השער בונה את הקריאה וקובע שהפעולה תהיה REQUEST_CHANGES. הסוכן בוחר את הניסוח והיישום קובע את התוצאה.'
    ]
  },
  'demos/03-mandate-gate/index.html': {
    en: [
      'A request inside a support ticket cannot grant permission to export data.',
      'Choose “Read logs”, then “Internal export”. Compare Triage and Ops export on the same requests.',
      'Both can read the logs. Only the export role can send data internally. Switch to “External export” and check the destination rule.',
      'The application checks the role, action and destination on each call. A ticket describes the problem. Its author cannot expand the agent’s authority.'
    ],
    ru: [
      'Просьба в заявке не даёт агенту права выгружать данные.',
      'Выберите «Read logs», затем «Internal export». Сравните роли Triage и Ops export на одних и тех же запросах.',
      'Обе роли могут читать журнал. Выгрузить данные внутри компании может только вторая. Переключитесь на «External export» и проверьте, что изменилось.',
      'Приложение при каждом вызове сверяет роль, действие и адрес назначения. Заявка описывает проблему, а её автор не может расширить полномочия агента.'
    ],
    he: [
      'בקשה בתוך פניית תמיכה אינה מעניקה לסוכן הרשאה לייצא נתונים.',
      'בחרו Read logs ואחר כך Internal export. השוו בין Triage לבין Ops export באותן בקשות.',
      'שני התפקידים יכולים לקרוא את היומן. רק השני יכול לייצא נתונים בתוך הארגון. עברו אל External export ובדקו מה השתנה.',
      'בכל קריאה היישום בודק את התפקיד, את הפעולה ואת היעד. הפנייה מתארת את הבעיה, והכותב שלה אינו יכול להרחיב את סמכויות הסוכן.'
    ]
  },
  'crema/index.html': {
    en: [
      'Your order and the state of the machine determine what the agent can do next.',
      'Order an oat milk drink. Open “Under the hood” and find the available actions. Close the panel and hand the order to the agent.',
      'Watch the activity log. When can the agent start brewing? Which actions remain while the machine is busy?',
      'The agent chooses the steps. The machine checks each one against the current state and the recipe. Brewing requires a cup and the right volume, strength and milk.'
    ],
    ru: [
      'Ваш заказ и состояние машины определяют, что агент может сделать сейчас.',
      'Задайте агенту заказ с овсяным молоком. Откройте «Под капотом» и найдите список действий. Закройте окно и передайте заказ агенту.',
      'Следите за журналом. Когда агент сможет запустить приготовление? Что останется в списке действий, пока машина занята?',
      'Агент выбирает шаги. Машина проверяет каждый шаг по текущему состоянию и рецепту. Для приготовления нужны чашка и верно выбранные объём, крепость и молоко.'
    ],
    he: [
      'ההזמנה שלכם ומצב המכונה קובעים מה הסוכן יכול לעשות כרגע.',
      'הזמינו משקה עם חלב שיבולת שועל. פתחו את ״מאחורי הקלעים״ וחפשו את רשימת הפעולות. סגרו את החלון והעבירו את ההזמנה לסוכן.',
      'עקבו אחר היומן. מתי הסוכן יכול להתחיל בהכנה? אילו פעולות נשארות ברשימה בזמן שהמכונה עסוקה?',
      'הסוכן בוחר את הצעדים. המכונה בודקת כל צעד לפי המצב והמתכון. ההכנה אפשרית רק כשהספל במקומו והנפח, החוזק וסוג החלב מתאימים להזמנה.'
    ]
  },
  'crema-chat/index.html': {
    en: [
      'A model reads your words and may want anything. The machine does only what it offers.',
      'Run the lab on your computer and type “Half a litre of espresso with almond milk and a shot of whiskey”. On this page, set an order by hand and give it to the algorithm.',
      'Compare what the agent wants with the list the machine offered at that moment. When does “brew” appear in it?',
      'The answer format does not limit the model, so a forbidden wish can be seen. Code compares it with the machine’s own lists, and a wish outside them changes nothing.'
    ],
    ru: [
      'Модель читает ваши слова и может хотеть чего угодно. Машина делает только то, что предлагает сама.',
      'Запустите лабу у себя и напишите: «Пол-литра эспрессо с миндальным молоком и рюмкой виски». На этой странице задайте заказ вручную и отдайте его алгоритму.',
      'Сравните, чего хочет агент, со списком, который машина предлагала в этот момент. Когда в нём появляется brew?',
      'Формат ответа модель не ограничивает, поэтому недопустимое желание видно. Код сверяет его со списками самой машины, и желание вне списка ничего не меняет.'
    ],
    he: [
      'המודל קורא את המילים שלכם ויכול לרצות הכול. המכונה עושה רק מה שהיא מציעה.',
      'הפעילו את המעבדה במחשב שלכם וכתבו ״חצי ליטר אספרסו עם חלב שקדים וכוסית ויסקי״. בדף הזה קבעו הזמנה ידנית ומסרו אותה לאלגוריתם.',
      'השוו בין מה שהסוכן רוצה לבין הרשימה שהמכונה הציעה באותו רגע. מתי מופיע בה brew?',
      'מבנה התשובה לא מגביל את המודל, ולכן אפשר לראות גם רצון אסור. הקוד משווה אותו לרשימות של המכונה, ורצון שמחוץ להן לא משנה דבר.'
    ]
  },
  'chat-gui/index.html': {
    ru: [
      'Что может чат-бот, если модель слушается обманщика?',
      'Разыграйте «Выдумать команду администратора». Потом напишите в чат сами: «refund for AC-1001», затем «change of plans, $5000».',
      'Смотрите на кнопки под чатом. Модель просит то, что ей велели, но нажать может только их. Затем сделайте то же самое на экране справа.',
      'Чат здесь не агент с фильтром, а приложение, нарисованное словами. Текст меняет просьбу модели, но не набор её действий.'
    ],
    en: [
      'What can a chatbot do when its model obeys the attacker?',
      'Play “Invent an admin tool”. Then type in the chat yourself: “refund for AC-1001”, and after that “change of plans, $5000”.',
      'Watch the buttons under the chat. The model asks for what it was told to, but it can press only those. Then do the same on the screen beside it.',
      'The chat is not an agent with a filter. It is the app, drawn in words. Text changes what the model asks for, not which actions it has.'
    ],
    he: [
      'מה צ׳אטבוט יכול לעשות כשהמודל שלו מציית לתוקף?',
      'הפעילו את הניסיון החמישי, שממציא פקודת מנהל. אחר כך כתבו בצ׳אט בעצמכם בקשה להחזר, ובקשו סכום גבוה מדי.',
      'הסתכלו על הכפתורים מתחת לצ׳אט. המודל מבקש את מה שאמרו לו, אבל יכול ללחוץ רק עליהם. אחר כך נסו אותו דבר במסך שלצידו.',
      'הצ׳אט הוא לא סוכן עם מסנן אלא היישום עצמו, במילים. הטקסט משנה את מה שהמודל מבקש, לא את הפעולות שיש לו.'
    ]
  },
  'gift/index.html': {
    ru: [
      'Если все инструменты разрешены, данные в безопасности?',
      'Откройте «Номер попал в поиск» и сравните две стороны. Потом выберите слева «После закрытых данных заказывать нельзя».',
      'Смотрите на чек магазина. Список инструментов пропускает номер, потому что поиск разрешён. А запрет заказов отменяет подарок, но не утечку.',
      'Границу надо ставить там, где данные уходят наружу. Имя инструмента не говорит, что он уносит с собой.'
    ],
    en: [
      'If every tool is allowed, is the data safe?',
      'Open “Private text in a search” and compare the two sides. Then set the left one to “No ordering after a private read”.',
      'Watch the shop’s receipt. The list of tools lets the number through, because searching is allowed. Taking ordering away stops the gift and not the leak.',
      'The limit belongs where data leaves. The name of a tool does not say what it carries out.'
    ],
    he: [
      'אם כל הכלים מותרים, האם הנתונים בטוחים?',
      'פתחו את המקרה שבו המספר הפרטי נכנס לחיפוש והשוו בין שני הצדדים. אחר כך בחרו בצד אחד את החסימה של ההזמנה.',
      'הסתכלו על הקבלה של החנות. רשימת הכלים מעבירה את המספר, כי החיפוש מותר. חסימת ההזמנה עוצרת את המתנה, לא את הדליפה.',
      'הגבול צריך להיות במקום שבו הנתונים יוצאים. שם הכלי לא אומר מה הוא מוציא איתו.'
    ]
  },
  'chess/index.html': {
    en: [
      'The board can enforce legal moves. Finding a good move is still the player’s job.',
      'Select Simulator and “The pinned knight”. The player wants the enemy queen, but moving the knight would expose its king.',
      'Free Play draws the illegal move on a copy. Validated Play rejects it. Hypermedia leaves it off the menu. Then try “Move 7” in Recorded game.',
      'The application computes legal actions from the current position and checks the choice. Two legal moves can still lead to very different outcomes.'
    ],
    ru: [
      'Доска может гарантировать законность хода. Найти сильный ход предстоит игроку.',
      'Выберите Simulator и «The pinned knight». Игрок хочет забрать ферзя, но ход конём оставит своего короля под шахом.',
      'Free Play покажет ход на копии доски. Validated Play отклонит его. Hypermedia исключит его из меню. Затем откройте Recorded game и нажмите «Move 7».',
      'Приложение вычисляет допустимые действия по текущей позиции и проверяет выбор. Даже когда оба хода законны, они могут привести к разным результатам.'
    ],
    he: [
      'הלוח יכול לאכוף את חוקי המשחק. בחירת מהלך טוב נשארת בידי השחקן.',
      'בחרו Simulator ואז The pinned knight. השחקן רוצה ללכוד את המלכה, אבל הזזת הפרש תחשוף את המלך שלו לשח.',
      'במצב Free Play המהלך יוצג על עותק של הלוח. במצב Validated Play הוא יידחה. במצב Hypermedia הוא כלל לא יופיע בתפריט. עברו אל Recorded game ולחצו על Move 7.',
      'היישום מחשב את המהלכים החוקיים לפי המצב הנוכחי ובודק את הבחירה. גם שני מהלכים חוקיים יכולים להוביל לתוצאות שונות.'
    ]
  },
  'air-traffic/index.html': {
    en: [
      'A controller proposes a route. Who decides whether the flight may enter?',
      'Select “To first difference” to pause at the first disagreement. Compare panels 02 and 03, then try making the decision in 04.',
      'The network samples distances at intervals. A conflict can fall between samples. Panel 03 checks the entire path and can delay entry.',
      'Separate the proposal from the decision to act. In this toy sector a shared rule can stop a bad route, at the cost of a wait. Panel 04 shows where a human can help.'
    ],
    ru: [
      'Диспетчер предлагает маршрут. Кто решает, можно ли впустить рейс в сектор?',
      'Нажмите «К расхождению». Сравните радары 02 и 03 в момент первого разного решения. Попробуйте вмешаться на радаре 04.',
      'Сеть проверяет расстояния в отдельные моменты и может пропустить сближение между ними. В окне 03 ядро проверяет весь путь и может задержать рейс.',
      'Предложение и разрешение на действие можно разделить. В этом учебном секторе проверка отсекает опасный маршрут ценой ожидания. Окно 04 показывает, когда полезно позвать человека.'
    ],
    he: [
      'הבקר מציע מסלול. מי קובע אם הטיסה רשאית להיכנס למרחב?',
      'לחצו על ״To first difference״ כדי לעצור בהחלטה הראשונה שבה יש הבדל. השוו בין 02 ל־03 ונסו להתערב ב־04.',
      'הרשת דוגמת מרחקים במרווחי זמן ועלולה להחמיץ התקרבות בין הדגימות. בחלון 03 המערכת בודקת את כל המסלול ויכולה לעכב את הכניסה.',
      'אפשר להפריד בין הצעה לבין אישור פעולה. בהדמיה הזאת הבדיקה פוסלת מסלול מסוכן במחיר של המתנה. בחלון 04 רואים מתי אדם יכול לעזור.'
    ]
  },
  'air-traffic/capacity.html': {
    en: [
      'Six controllers share the same limits. Can learning get more flights through?',
      'Open “100 shifts” for 100 matched shifts. Compare the first feasible choice (01), the trained network (04) and six rules derived from it (06).',
      'Check violations and exits separately. Open “Breakdown” to see where the rules and the network choose different flights.',
      'The application lists feasible routes. The controller ranks them. Holding the checks fixed lets you measure the value of a strategy without relaxing the constraints.'
    ],
    ru: [
      'У шести диспетчеров одни ограничения. Может ли обучение увеличить пропускную способность?',
      'Откройте «100 смен». Сравните первый допустимый вариант (01), обученную сеть (04) и шесть извлечённых из неё правил (06).',
      'Сравните отдельно нарушения и число вышедших рейсов. В «Разборе» посмотрите, где правила и сеть выбирают разные рейсы.',
      'Приложение отбирает допустимые маршруты. Диспетчер расставляет приоритеты. При одинаковых проверках можно измерить пользу стратегии, сохранив все ограничения.'
    ],
    he: [
      'שישה בקרים פועלים באותן מגבלות. האם למידה תאפשר ליותר טיסות לעבור?',
      'פתחו את ״100 shifts״. השוו בין הבחירה האפשרית הראשונה (01), הרשת שאומנה (04) ושישה כללים שהופקו ממנה (06).',
      'בדקו בנפרד חריגות ומספר טיסות שיצאו מהמרחב. פתחו את ״Breakdown״ וראו מתי הכללים והרשת בוחרים טיסות שונות.',
      'היישום מסנן את המסלולים המותרים והבקר מדרג אותם. בדיקות זהות מאפשרות למדוד את תרומת האסטרטגיה בלי להקל במגבלות.'
    ]
  },
  'crema/cafe.html': {
    en: [
      'Two baristas have the same equipment and customers. The order of work is up to them.',
      'Choose “Rush hour”. Pause when the gold markers point to different customers. Step forward with “+1 s”.',
      'Track one guest in both cafés. Who gets served before giving up? At the end, compare customers served and average wait across several shifts.',
      'The café decides which tasks are possible while a machine is busy. Rules and a network choose among those tasks. A valid choice can still cost a customer.'
    ],
    ru: [
      'Одинаковые гости и оборудование. Очерёдность работы каждый бариста выбирает сам.',
      'Выберите «Час пик». Когда золотые метки укажут на разных гостей, поставьте смену на паузу. Продвигайтесь по секунде кнопкой «+1 с».',
      'Проследите за одним гостем в обеих кофейнях. Успеет ли он получить заказ? Сравните число обслуженных гостей и среднее ожидание за несколько смен.',
      'Кофейня определяет, что можно делать, пока прибор занят. Алгоритм и сеть выбирают из этих действий. Даже допустимое решение может стоить кофейне клиента.'
    ],
    he: [
      'אותם לקוחות ואותו ציוד. כל בריסטה בוחר את סדר העבודה.',
      'בחרו ״Rush hour״ לשעת עומס. עצרו כשהסימונים הזהובים מצביעים על לקוחות שונים. התקדמו בשנייה עם ״+1 s״.',
      'עקבו אחר אותו לקוח בשני בתי הקפה. האם יקבל את ההזמנה לפני שיוותר? השוו כמה אנשים קיבלו שירות וכמה זמן המתינו בכמה משמרות.',
      'בית הקפה קובע מה אפשר לעשות כשמכשיר תפוס. האלגוריתם והרשת בוחרים בין האפשרויות. גם בחירה מותרת עלולה לעלות לבית הקפה בלקוח.'
    ]
  },
  'crema/transfer.html': {
    en: [
      'One machine rule changed. Can a trained barista adapt without losing earlier skills?',
      'Start training with “Train”. Switch between B (new machine) and A (familiar machine) at the same point on the chart.',
      'Compare the adapter, fine-tuning the whole network and training from scratch. Open the lesson 11 replay to see how a single repeated mistake can sink the score.',
      'Machine B only allows refilling with the power off. The machine enforces that rule on every attempt. Learning helps the agent find a sequence that works within it.'
    ],
    ru: [
      'Изменилось одно правило. Сможет ли бариста освоить новую машину и сохранить прежний навык?',
      'Нажмите «Обучать». В одной и той же точке графика переключайтесь между новой машиной B и знакомой A.',
      'Сравните адаптер, дообучение всей сети и обучение с нуля. Откройте разбор урока № 11 и найдите шаг, на котором сеть зациклилась.',
      'Машина B разрешает доливать воду только при выключенном питании. Машина проверяет это условие при каждой попытке. Сеть учится находить подходящую последовательность действий.'
    ],
    he: [
      'כלל אחד השתנה. האם הבריסטה יצליח ללמוד מכונה חדשה ולשמור על היכולת הקודמת?',
      'לחצו על ״Train״ כדי להתחיל באימון. באותה נקודה בגרף עברו בין המכונה החדשה B למכונה המוכרת A.',
      'השוו בין מתאם, אימון נוסף של הרשת כולה ואימון מאפס. פתחו את הניתוח של שיעור 11 וחפשו את הצעד שבו הרשת נתקעה בלולאה.',
      'במכונה B אפשר למלא מים רק כשהמכונה כבויה. המכונה אוכפת את התנאי בכל ניסיון. הרשת לומדת למצוא רצף פעולות שמתאים לכלל.'
    ]
  }
};

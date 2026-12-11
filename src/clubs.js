// الصيغة: الاسم الإنجليزي|الاسم العربي|المجموعة — عدّل أو أضف أي نادي بسطر جديد
const RAW = `
Al-Hilal|الهلال|السعودية
Al-Nassr|النصر|السعودية
Al-Ittihad|الاتحاد|السعودية
Al-Ahli Saudi|الأهلي السعودي|السعودية
Al-Qadsiah|القادسية|السعودية
Al-Shabab|الشباب|السعودية
Al-Ettifaq|الاتفاق|السعودية
Al-Taawoun|التعاون|السعودية
Al-Fayha|الفيحاء|السعودية
Al-Fateh|الفتح|السعودية
Al-Khaleej|الخليج|السعودية
Al-Raed|الرائد|السعودية
Al-Okhdood|الأخدود|السعودية
Al-Riyadh|الرياض|السعودية
Damac|ضمك|السعودية
Al-Kholood|الخلود|السعودية
Al-Hazem|الحزم|السعودية
Al-Wehda|الوحدة|السعودية
Real Madrid|ريال مدريد|إسبانيا
FC Barcelona|برشلونة|إسبانيا
Atletico Madrid|أتلتيكو مدريد|إسبانيا
Sevilla|إشبيلية|إسبانيا
Valencia|فالنسيا|إسبانيا
Villarreal|فياريال|إسبانيا
Athletic Bilbao|أتلتيك بلباو|إسبانيا
Real Sociedad|ريال سوسيداد|إسبانيا
Real Betis|ريال بيتيس|إسبانيا
Manchester United|مانشستر يونايتد|إنجلترا
Manchester City|مانشستر سيتي|إنجلترا
Liverpool|ليفربول|إنجلترا
Arsenal|أرسنال|إنجلترا
Chelsea|تشيلسي|إنجلترا
Tottenham Hotspur|توتنهام|إنجلترا
Newcastle United|نيوكاسل|إنجلترا
Aston Villa|أستون فيلا|إنجلترا
West Ham United|وست هام|إنجلترا
Everton|إيفرتون|إنجلترا
Leeds United|ليدز يونايتد|إنجلترا
Leicester City|ليستر سيتي|إنجلترا
Juventus|يوفنتوس|إيطاليا
AC Milan|ميلان|إيطاليا
Inter Milan|إنتر ميلان|إيطاليا
AS Roma|روما|إيطاليا
Napoli|نابولي|إيطاليا
Lazio|لاتسيو|إيطاليا
Fiorentina|فيورنتينا|إيطاليا
Atalanta|أتالانتا|إيطاليا
Bayern Munich|بايرن ميونخ|ألمانيا
Borussia Dortmund|بوروسيا دورتموند|ألمانيا
Bayer Leverkusen|باير ليفركوزن|ألمانيا
RB Leipzig|لايبزيغ|ألمانيا
Schalke 04|شالكه|ألمانيا
Eintracht Frankfurt|آينتراخت فرانكفورت|ألمانيا
Paris Saint-Germain|باريس سان جيرمان|فرنسا
Olympique Marseille|مارسيليا|فرنسا
Olympique Lyonnais|ليون|فرنسا
AS Monaco|موناكو|فرنسا
Lille|ليل|فرنسا
Benfica|بنفيكا|البرتغال
FC Porto|بورتو|البرتغال
Sporting CP|سبورتينغ لشبونة|البرتغال
Ajax|أياكس|هولندا
PSV Eindhoven|آيندهوفن|هولندا
Feyenoord|فينورد|هولندا
Galatasaray|غلطة سراي|تركيا
Fenerbahce|فنربخشة|تركيا
Besiktas|بشيكتاش|تركيا
Celtic|سلتيك|اسكتلندا
Rangers|رينجرز|اسكتلندا
Club Brugge|كلوب بروج|بلجيكا
Anderlecht|أندرلخت|بلجيكا
Red Bull Salzburg|ريد بول سالزبورغ|النمسا
Shakhtar Donetsk|شاختار دونيتسك|أوكرانيا
Dynamo Kyiv|دينامو كييف|أوكرانيا
Olympiacos|أولمبياكوس|اليونان
Red Star Belgrade|النجم الأحمر|صربيا
Boca Juniors|بوكا جونيورز|الأرجنتين
River Plate|ريفر بليت|الأرجنتين
Flamengo|فلامنغو|البرازيل
Palmeiras|بالميراس|البرازيل
Santos|سانتوس|البرازيل
Corinthians|كورنثيانز|البرازيل
Sao Paulo|ساو باولو|البرازيل
Gremio|غريميو|البرازيل
Penarol|بينارول|أوروغواي
Nacional Uruguay|ناسيونال أوروغواي|أوروغواي
Colo-Colo|كولو كولو|تشيلي
Club America|كلوب أمريكا|المكسيك
Chivas Guadalajara|تشيفاس|المكسيك
Inter Miami|إنتر ميامي|أمريكا
LA Galaxy|لوس أنجلوس غالاكسي|أمريكا
Al Ahly Egypt|الأهلي المصري|مصر
Zamalek|الزمالك|مصر
Wydad Casablanca|الوداد|المغرب
Raja Casablanca|الرجاء|المغرب
Esperance Tunis|الترجي|تونس
Mamelodi Sundowns|ماميلودي صنداونز|جنوب أفريقيا
Al-Sadd|السد|قطر
Al-Duhail|الدحيل|قطر
Al-Ain|العين|الإمارات
Al-Wahda Abu Dhabi|الوحدة الإماراتي|الإمارات
Shabab Al-Ahli Dubai|شباب الأهلي دبي|الإمارات
Sharjah|الشارقة|الإمارات
Esteghlal|استقلال طهران|إيران
Persepolis|برسبوليس|إيران
Urawa Red Diamonds|أوراوا ريد دايموندز|اليابان
Kashima Antlers|كاشيما أنتلرز|اليابان
Jeonbuk Hyundai|جونبوك|كوريا الجنوبية
Ulsan HD|أولسان|كوريا الجنوبية
`;
export const CLUBS = RAW.trim().split("\n").map(l => { const [en, ar, g] = l.split("|"); return { id: en, en, ar, g }; });

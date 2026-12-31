/** The texts of the sample data in Turkish. Every text of load.mjs needs an entry here, or loading them stops. */
export const turkish = {
  // Products and what is checked
  "Drive shaft 20 mm": "Tahrik mili 20 mm",
  "Outer diameter": "Dış çap",
  Length: "Uzunluk",
  "Roughness Ra": "Yüzey pürüzlülüğü (Ra)",
  "Free of scratches": "Çizik yok",
  "Flange DN 80": "Flanş DN 80",
  "Bore diameter": "Delik çapı",
  Flatness: "Düzlemsellik",
  "Bolt holes complete": "Cıvata delikleri tam",
  "Bushing 30 x 10": "Burç 30 x 10",
  "Inner diameter": "İç çap",
  Hardness: "Sertlik",
  "Pump housing, sample part": "Pompa gövdesi, numune parça",

  // Defect types
  "Out of tolerance": "Tolerans dışı",
  "Surface damage": "Yüzey hasarı",
  "Operation missing": "Eksik işlem",
  "Wrong hardness": "Hatalı sertlik",
  "Mixed parts": "Parça karışıklığı",

  // The months before
  "Outer diameter too large on one of five.":
    "Beş numunenin birinde dış çap büyük.",
  "There is enough material left to grind to size.":
    "İstenen ölçüye getirmek için yeterli taşlama payı var.",
  "24 parts ground to size and measured.":
    "24 parça istenen ölçüye taşlandı ve ölçüldü.",
  "Two of eight bolt holes are not drilled.":
    "Sekiz cıvata deliğinden ikisi delinmemiş.",
  "The holes can still be drilled.": "Delikler sonradan delinebilir.",
  "Holes drilled on 8 parts and checked with the template.":
    "8 parçanın eksik delikleri açıldı ve şablonla kontrol edildi.",
  "Scratches on one of three samples.": "Üç numunenin birinde çizik var.",
  "The scratches are shallow and can be polished.":
    "Çizikler yüzeysel, polisajla giderilebilir.",
  "15 parts polished.": "15 parçaya polisaj yapıldı.",
  "Inner diameter too small on one of five.":
    "Beş numunenin birinde iç çap küçük.",
  "The bore can be honed to size.":
    "Delik honlanarak istenen ölçüye getirilebilir.",
  "90 parts honed and measured.": "90 parça honlandı ve ölçüldü.",
  "Flatness 0.071 mm. At most 0.05 mm.":
    "Düzlemsellik sapması 0,071 mm. İzin verilen en yüksek değer 0,05 mm.",
  "The face can be turned again.": "Alın yüzeyi yeniden tornalanabilir.",
  "10 parts turned and measured.": "10 parça tornalandı ve ölçüldü.",
  "Roughness Ra 1.1 µm on one of three.":
    "Üç numunenin birinde Ra değeri 1,1 µm ölçüldü.",
  "One more pass on the grinding machine is enough.":
    "Taşlama tezgâhında bir paso daha yeterli.",
  "30 parts ground again.": "30 parça yeniden taşlandı.",
  "Rework checked.": "Yeniden işlenen parçalar kontrol edildi.",
  "Both samples are far too soft.": "Numunelerin ikisi de çok yumuşak.",
  "The parts were never hardened, and the material is not known.":
    "Parçalara sertleştirme işlemi yapılmamış. Malzeme de bilinmiyor.",
  "All 800 parts scrapped.": "800 parçanın tamamı hurdaya ayrıldı.",
  "Not hardened.": "Sertleştirilmemiş.",

  // The shaft whose diameter drifts
  "Outer diameter too large on two of five samples. The parts can be ground again.":
    "Beş numunenin ikisinde dış çap büyük. Parçalar yeniden taşlanabilir.",
  "Shaft diameter drifts upwards": "Mil çapı giderek büyüyor",
  "36 parts ground to 20.00 mm and measured one by one.":
    "36 parça 20,00 mm'ye taşlandı ve tek tek ölçüldü.",
  "Outer diameter too large again, on the last parts of the shift.":
    "Vardiya sonunda üretilen parçalarda dış çap yine büyük çıktı.",
  "Same finding as in lot 26-1210.":
    "26-1210 numaralı partide de aynı hata görüldü.",
  "The grinding wheel is dressed after 400 parts. From about 350 parts on it is worn, and the diameter grows.\nThe interval was set for the old wheel type and never checked for the new one.":
    "Taşlama taşı 400 parçada bir bileniyor. Yaklaşık 350 parçadan sonra taş aşınıyor ve mil çapı büyümeye başlıyor.\nBileme aralığı eski taşa göre belirlenmiş. Yeni taş için uygun olup olmadığı hiç kontrol edilmemiş.",
  "Dress the grinding wheel after 250 parts and write it into the work instruction":
    "Taşı 250 parçada bir bilemek ve bileme aralığını iş talimatına eklemek",
  "Measure one shaft every 50 parts for two weeks":
    "İki hafta boyunca her 50 parçada bir mil çapını ölçmek",
  "Ask the supplier how long the new wheel stays sharp":
    "Yeni taşın kaç parçada bir bilenmesi gerektiğini tedarikçiye sormak",
  "Instruction updated and explained to both shifts.":
    "İş talimatı güncellendi ve her iki vardiyadaki çalışanlara anlatıldı.",

  // Used as it is
  "Flatness 0.056 mm instead of 0.05 mm on one of two samples.":
    "İki numunenin birinde düzlemsellik sapması 0,056 mm ölçüldü. Üst sınır 0,05 mm.",
  "The gasket evens out up to 0.1 mm, so the flange still seals.":
    "Conta 0,1 mm’ye kadar olan sapmaları telafi ettiği için flanşta sızdırmazlık sorunu oluşmuyor.",
  "Deviation written on the delivery note.": "Sapma irsaliyeye yazıldı.",
  "Hardness 57.4 HRC on one of two samples. At least 58 HRC are required.":
    "İki numunenin birinde sertlik 57,4 HRC. En az 58 HRC olmalı.",
  "These bushings are for the low-load version, which needs 55 HRC.":
    "Bu burçlar düşük yük altında çalışan modelde kullanılacak, 55 HRC yeterli.",

  // Scrapped and rejected
  "Bushings of two materials in one box. They cannot be told apart by eye.":
    "Aynı kutuda iki farklı malzemeden üretilmiş burçlar var. Gözle ayırt edilemiyorlar.",
  "Sorting by hardness costs more than new parts.":
    "Sertliğe göre ayıklamak yeni parça üretmekten pahalı.",
  "All 120 parts scrapped, box marked and emptied.":
    "120 parçanın tamamı hurdaya ayrıldı, kutu işaretlenip boşaltıldı.",
  "Material mixed up.": "Malzeme karışmış.",

  // A decision is still needed
  "Scratches along the shaft on one of three samples, probably from the transport box.":
    "Üç numunenin birinde mil boyunca çizikler var. Muhtemelen taşıma kasasından kaynaklanıyor.",
};

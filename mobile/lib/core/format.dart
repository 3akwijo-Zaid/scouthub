/// One wording for numbers, roles and dates, the same as the web app.
library;

const _leagues = {'FR1': 'Ligue 1', 'ES1': 'LaLiga', 'GB1': 'Premier League', 'IT1': 'Serie A', 'L1': 'Bundesliga'};

const _roles = {
  'attack': 'Attaquant', 'midfield': 'Milieu', 'defender': 'Défenseur', 'goalkeeper': 'Gardien',
  'centre-back': 'Défenseur central', 'left-back': 'Latéral gauche', 'right-back': 'Latéral droit',
  'defensive midfield': 'Milieu défensif', 'central midfield': 'Milieu central', 'attacking midfield': 'Milieu offensif',
  'left midfield': 'Milieu gauche', 'right midfield': 'Milieu droit', 'left winger': 'Ailier gauche', 'right winger': 'Ailier droit',
  'centre-forward': 'Avant-centre', 'second striker': 'Second attaquant',
};

const _userRoles = {'ADMIN': 'Administrateur', 'ANALYST': 'Analyste', 'SCOUT': 'Scout', 'RECRUITER': 'Recruteur'};

const _months = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

String league(String? code) => code == null ? '' : _leagues[code.toUpperCase()] ?? code;

String role(String? value) => value == null ? '' : _roles[value.toLowerCase()] ?? value;

/// "Central", under a shirt on the pitch where two neighbours leave no room for more.
String shortRole(String? value) => switch (role(value)) {
  'Défenseur central' => 'Central',
  'Milieu central' => 'Milieu',
  'Milieu défensif' => 'Sentinelle',
  'Milieu offensif' => 'Meneur',
  final other => other,
};

String userRole(String value) => _userRoles[value] ?? value;

String decimal(double value, [int digits = 1]) => value.toStringAsFixed(digits).replaceAll('.', ',');

/// 1518 → "1 518", with a thin non-breaking space
String thousands(int value) => value.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+$)'), (_) => '\u202f');

/// 12 500 000 → "13 M€", 1 500 000 → "1,5 M€", 800 000 → "800 k€"
String money(int? value) {
  if (value == null) return 'Valeur inconnue';
  if (value >= 1000000) return '${decimal(value / 1000000, value < 10000000 && value % 1000000 != 0 ? 1 : 0)} M€';
  return '${(value / 1000).round()} k€';
}

String plural(int count, String one, [String? many]) => '${thousands(count)} ${count < 2 ? one : many ?? '${one}s'}';

String day(DateTime date) {
  final d = date.toLocal();
  return '${d.day == 1 ? '1er' : d.day} ${_months[d.month - 1]}${d.year == DateTime.now().year ? '' : ' ${d.year}'}';
}

/// "janv.", for a small space
String shortMonth(DateTime date) => const ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][date.month - 1];

/// Two letters for a player without a photo.
String initials(String name) {
  final words = name.trim().split(RegExp(r'[\s-]+'));
  if (words.first.isEmpty) return '?';
  return (words.first[0] + (words.length > 1 ? words.last[0] : '')).toUpperCase();
}

String signed(double pct) => pct.round() == 0 ? 'stable' : '${pct > 0 ? '+' : '−'}${pct.abs().round()} %';

const _clubs = {
  'Società Sportiva Lazio S.p.A.': 'Lazio', 'Associazione Sportiva Roma': 'Roma', 'Bologna Football Club 1909': 'Bologna', 'Inter Milan': 'Inter',
  'Olympique Lyon': 'Lyon', 'Olympique Marseille': 'Marseille', 'Paris Saint-Germain': 'PSG', 'Borussia Mönchengladbach': 'Gladbach', 'Borussia Dortmund': 'Dortmund',
  'Bayern Munich': 'Bayern', 'Bayer 04 Leverkusen': 'Leverkusen', 'Eintracht Frankfurt': 'Francfort', 'Atlético de Madrid': 'Atlético', 'Athletic Bilbao': 'Bilbao',
  'Real Betis Balompié': 'Betis', 'RCD Espanyol Barcelona': 'Espanyol', 'Deportivo de La Coruña': 'La Corogne', 'Stade Brestois 29': 'Brest', 'Stade Rennais FC': 'Rennes',
  'RC Strasbourg Alsace': 'Strasbourg', 'Brighton & Hove Albion': 'Brighton', 'Tottenham Hotspur': 'Tottenham', 'Newcastle United': 'Newcastle', 'Paris FC': 'Paris FC',
  'TSG 1899 Hoffenheim': 'Hoffenheim', 'LOSC Lille': 'Lille', 'ESTAC Troyes': 'Troyes', 'Hamburger SV': 'Hambourg', 'AC Milan': 'Milan', 'AS Monaco': 'Monaco',
};

final _before = RegExp(r'^(1\. ?FC|1\. ?FSV|AFC|FC|SC|SV|SSC|ACF|AC|AS|US|UC|CA|RC|OGC|AJ|VfB|VfL|RB) '), _after = RegExp(r' (FC|CF|AFC|UD|SCO|AC|BC|CFC|Calcio|1907|1913|04|05|07)( 1913)?$');

/// The name people say: "Arsenal FC" → "Arsenal".
String club(String? name) => name == null ? '' : _clubs[name] ?? name.replaceFirst(_before, '').replaceFirst(_after, '');

const _weekdays = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

/// "aujourd’hui", "demain", "samedi 2 janvier"
String nearDay(DateTime date, [DateTime? today]) {
  final now = today ?? DateTime.now(), days = DateTime.utc(date.year, date.month, date.day).difference(DateTime.utc(now.year, now.month, now.day)).inDays;
  return switch (days) { 0 => 'aujourd’hui', 1 => 'demain', -1 => 'hier', _ => '${_weekdays[date.weekday - 1]} ${date.day == 1 ? '1er' : date.day} ${_months[date.month - 1]}' };
}

/// "lun", for a small space
String shortWeekday(DateTime date) => _weekdays[date.weekday - 1].substring(0, 3);

String hour(DateTime date) => '${date.hour.toString().padLeft(2, '0')}:${date.minute.toString().padLeft(2, '0')}';

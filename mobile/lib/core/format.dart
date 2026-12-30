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

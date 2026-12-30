import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';

import 'models.dart';

/// What the phone keeps for the ground, where the network is bad: the last answers of the server, the photos, and every
/// player it has seen. Read and written at once: these are small files, and a page must not wait for them.
class Pocket {
  Pocket(Directory home) : _folder = Directory('${home.path}/pocket');

  final Directory _folder;

  static const _most = 600, _mostPlayers = 400;
  int _written = 0;
  Map<int, Json>? _players;

  File _file(String key) => File('${_folder.path}/${key.replaceAll(RegExp('[^A-Za-z0-9]+'), '_')}');

  bool has(String key) => _file(key).existsSync();

  void keep(String key, Object? answer) => keepBytes(key, utf8.encode(jsonEncode(answer)));

  Object? find(String key) {
    final bytes = findBytes(key);
    if (bytes == null) return null;
    try {
      return jsonDecode(utf8.decode(bytes));
    } on FormatException {
      return null; // the phone stopped in the middle of writing
    }
  }

  void keepBytes(String key, List<int> bytes) {
    try {
      _folder.createSync(recursive: true);
      _file(key).writeAsBytesSync(bytes);
      if (++_written % 25 == 0) _tidy();
    } on FileSystemException {
      // no room left: the app works as before, with the network
    }
  }

  Uint8List? findBytes(String key) {
    try {
      final file = _file(key);
      return file.existsSync() ? file.readAsBytesSync() : null;
    } on FileSystemException {
      return null;
    }
  }

  /// Adds players to the ones that can be found without network.
  void know(Iterable<Object?> players) {
    final all = _known();
    for (final p in players.cast<Json>()) {
      final id = p['id'];
      if (id is! int || p['name'] is! String) continue;
      final before = all.remove(id); // the last seen goes to the end
      all[id] = {...?before, for (final e in p.entries) if (e.value is! List && e.value is! Map && e.value != null) e.key: e.value};
    }
    while (all.length > _mostPlayers) {
      all.remove(all.keys.first);
    }
    keep('players', all.values.toList());
  }

  /// Players seen before whose name contains [name], the most expensive first.
  List<Player> players({String name = '', String? position}) {
    final wanted = plain(name);
    final found = [
      for (final p in _known().values)
        if (plain(p['name'] as String).contains(wanted) && (position == null || p['position'] == position)) Player.fromJson(p),
    ];
    return found..sort((a, b) => (b.marketValue ?? 0).compareTo(a.marketValue ?? 0));
  }

  Map<int, Json> _known() => _players ??= {for (final p in find('players') as List? ?? const []) (p as Json)['id'] as int: p};

  /// Another user, or another server: nothing of the first one may stay.
  void clear() {
    _players = null;
    try {
      if (_folder.existsSync()) _folder.deleteSync(recursive: true);
    } on FileSystemException {
      // already gone
    }
  }

  void _tidy() {
    final files = _folder.listSync().whereType<File>().toList();
    if (files.length <= _most) return;
    final age = {for (final f in files) f: f.lastModifiedSync()};
    files.sort((a, b) => age[a]!.compareTo(age[b]!));
    for (final f in files.take(files.length - _most)) {
      f.deleteSync();
    }
  }

  static const _accents = {
    'à': 'a', 'á': 'a', 'â': 'a', 'ã': 'a', 'ä': 'a', 'å': 'a', 'ç': 'c', 'ć': 'c', 'č': 'c', 'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e', 'ì': 'i', 'í': 'i',
    'î': 'i', 'ï': 'i', 'ñ': 'n', 'ń': 'n', 'ò': 'o', 'ó': 'o', 'ô': 'o', 'õ': 'o', 'ö': 'o', 'ø': 'o', 'š': 's', 'ś': 's', 'ù': 'u', 'ú': 'u', 'û': 'u',
    'ü': 'u', 'ý': 'y', 'ž': 'z', 'ź': 'z', 'ż': 'z', 'ł': 'l', 'ğ': 'g', 'ı': 'i', 'đ': 'd',
  };

  /// "Mbappé" → "mbappe"
  static String plain(String text) => text.trim().toLowerCase().split('').map((c) => _accents[c] ?? c).join();
}

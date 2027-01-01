import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart';

import '../../core/models.dart';

class OfflineMatches {
  OfflineMatches._(this.matches, this.details, this.lineups);
  final List<dynamic> matches;
  final Map<String, dynamic> details;
  final Map<String, dynamic> lineups;

  static OfflineMatches? _cached;

  static Future<OfflineMatches> load() async {
    final c = _cached;
    if (c != null) return c;
    try {
      final data = await rootBundle.load('assets/offline/matches_bundle.json.gz');
      final bytes = data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes);
      final decoded = utf8.decode(gzip.decode(bytes));
      final json = jsonDecode(decoded) as Map<String, dynamic>;
      final loaded = OfflineMatches._(
        (json['matches'] as List?) ?? const [],
        (json['details'] as Map?)?.cast<String, dynamic>() ?? const {},
        (json['lineups'] as Map?)?.cast<String, dynamic>() ?? const {},
      );
      _cached = loaded;
      return loaded;
    } catch (_) {
      final empty = OfflineMatches._(const [], const {}, const {});
      _cached = empty;
      return empty;
    }
  }

  static Future<List<dynamic>> matchesList() async => (await load()).matches;

  static Future<Json?> matchDetail(int id) async {
    final m = (await load()).details['$id'];
    if (m is Map) return m.cast<String, dynamic>();
    return null;
  }

  static Future<Map<String, dynamic>?> lineup(int id) async {
    final m = (await load()).lineups['$id'];
    if (m is Map) return m.cast<String, dynamic>();
    return null;
  }
}

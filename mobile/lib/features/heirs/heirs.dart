import '../../core/api_client.dart';
import '../../core/models.dart';

/// Above this he is no longer a discovery. A player whose value nobody has written down yet still is one.
const discoveryValue = 40000000;
const heirAge = 21;

/// From this age on, a player is looked at for the one who comes after him.
const starAge = 24;

/// A star, the young players who already play like him, and the teenagers who model themselves on him.
class Heirs {
  const Heirs({required this.star, required this.maxAge, required this.kids});

  final TwinResult star;

  /// The age that had to be allowed to find somebody: 21, or 23 when nobody younger does.
  final int maxAge;

  /// Teenagers of this season whose own closest model is the star.
  final List<Talent> kids;

  List<Twin> get heirs => star.twins;
}

/// The young players who already play like him: 21 at most, 23 when nobody younger does.
/// Mirrors web/src/features/heirs/heirs.ts.
Future<Heirs> heirsOf(ApiClient api, int id) async {
  Future<List<Talent>> loadKids() async {
    try {
      final page = await api.get<Json>('/talents', query: {'maxAge': 19, 'limit': 40});
      return [
        for (final t in page['talents'] as List? ?? const [])
          if ((t as Json)['playsLike'] case final Json like when (like['id'] as num?)?.toInt() == id) Talent.fromJson(t),
      ];
    } on ApiError {
      return const [];
    }
  }

  final kids = loadKids();
  for (final maxAge in [heirAge, 23]) {
    final answer = await api.get<Json>('/twins/players/$id', query: {
      'maxAge': maxAge,
      'maxValue': discoveryValue,
      'unknownValue': true,
      'excludeOwnClub': true,
      'limit': 6,
    });
    final star = TwinResult.fromJson(answer);
    if (star.twins.isNotEmpty || maxAge == 23) return Heirs(star: star, maxAge: maxAge, kids: await kids);
  }
  throw const ApiError('Aucune relève trouvée.');
}

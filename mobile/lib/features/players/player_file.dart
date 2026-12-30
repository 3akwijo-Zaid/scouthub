import '../../core/api_client.dart';
import '../../core/models.dart';

/// Everything on the page of a player.
typedef PlayerFile = ({Player player, SeasonLine? season, String? currentSeason, String? statsSeason, TwinResult? twins, List<Observation> observations});

/// His closest player at another club. The player page and the twin page ask the same thing, so that the phone keeps it once.
Future<TwinResult> loadTwin(ApiClient api, int id) async =>
    TwinResult.fromJson(await api.kept<Json>('/twins/players/$id', query: {'limit': 1, 'excludeOwnClub': true}));

Future<PlayerFile> loadPlayer(ApiClient api, int id) async {
  // the page lives without its extras: no twin for goalkeepers, no season before the update
  Future<T?> extra<T>(Future<T> work) async {
    try {
      return await work;
    } on ApiError {
      return null;
    }
  }

  final player = api.kept<Json>('/players/$id');
  final seasons = extra(api.kept<Json>('/players/$id/seasons')), twins = extra(loadTwin(api, id));
  final seen = extra(api.kept<Json>('/observations', query: {'playerId': id, 'size': 10}));
  final found = await player;
  api.pocket?.know([found]);
  final history = await seasons, current = history?['currentSeason'] as String?;
  final lines = [for (final s in history?['seasons'] as List? ?? const []) SeasonLine.fromJson(s as Json)];
  return (
    player: Player.fromJson(found),
    season: lines.where((l) => l.season == current).firstOrNull,
    currentSeason: current,
    statsSeason: history?['statsSeason'] as String?,
    twins: await twins,
    observations: [for (final o in (await seen)?['content'] as List? ?? const []) Observation.fromJson(o as Json)],
  );
}

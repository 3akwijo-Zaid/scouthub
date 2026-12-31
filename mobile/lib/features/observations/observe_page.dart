import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:geolocator/geolocator.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../core/outbox.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import '../players/players_page.dart';
import 'observation_card.dart';
import 'radar.dart';
import 'zones.dart';

/// Writing what one sees at the ground, thumb only: a shape to pull, a pitch to touch, an opinion.
class ObservePage extends StatefulWidget {
  const ObservePage({super.key, this.player, this.request});

  final Player? player;

  /// What a recruiter wants to know about him.
  final ObservationRequest? request;

  @override
  State<ObservePage> createState() => _ObservePageState();
}

class _ObservePageState extends State<ObservePage> {
  late Player? _player = widget.player;
  String? _unknown;
  Map<String, int> _ratings = const {};
  List<Zone> _zones = const [];
  Verdict? _verdict;
  late final _match = TextEditingController(text: widget.request?.matchLabel);
  final _place = TextEditingController(), _note = TextEditingController();
  Position? _position;
  Uint8List? _photo;
  bool _locating = false, _saving = false;

  /// What the others gave him, asked once per player.
  PlayerMarks _others = const PlayerMarks();
  int? _askedFor;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _askOthers();
  }

  Future<void> _askOthers() async {
    final id = _player?.id;
    if (id == null || id == _askedFor) return;
    _askedFor = id;
    try {
      final all = PlayerMarks.fromJson(await Services.of(context).api.kept<Json>('/observations/marks', query: {'playerId': id}));
      if (mounted && _askedFor == id) setState(() => _others = all);
    } on ApiError {
      // at the ground without network: he marks him alone
    }
  }

  String? get _name => _player?.name ?? _unknown;
  bool get _started => _ratings.isNotEmpty || _zones.isNotEmpty || _verdict != null || _photo != null || _note.text.trim().isNotEmpty;

  @override
  void dispose() {
    _match.dispose();
    _place.dispose();
    _note.dispose();
    super.dispose();
  }

  Future<void> _takePhoto(ImageSource source) async {
    try {
      // small enough for the network of a full stadium
      final file = await ImagePicker().pickImage(source: source, maxWidth: 1280, maxHeight: 1280, imageQuality: 78);
      if (file == null) return;
      final bytes = await file.readAsBytes();
      if (mounted) setState(() => _photo = bytes);
    } on PlatformException {
      if (mounted) toast(context, 'L’appareil photo n’est pas accessible. Vérifiez l’autorisation dans les réglages du téléphone.');
    }
  }

  Future<void> _locate() async {
    setState(() => _locating = true);
    String? problem;
    try {
      var allowed = await Geolocator.checkPermission();
      if (allowed == LocationPermission.denied) allowed = await Geolocator.requestPermission();
      if (allowed == LocationPermission.denied || allowed == LocationPermission.deniedForever) {
        problem = 'Position refusée. Vous pouvez écrire le nom du stade à la place.';
      } else {
        final position = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.medium, timeLimit: Duration(seconds: 12)));
        if (mounted) setState(() => _position = position);
      }
    } on Exception {
      problem = 'Position introuvable. Vérifiez que la localisation est activée.';
    }
    if (!mounted) return;
    setState(() => _locating = false);
    if (problem != null) toast(context, problem);
  }

  String? _trimmed(TextEditingController c) => c.text.trim().isEmpty ? null : c.text.trim();

  Future<void> _save() async {
    final verdict = _verdict;
    if (verdict == null) {
      toast(context, 'Choisissez votre avis avant d’enregistrer.');
      return;
    }
    setState(() => _saving = true);
    final box = Services.of(context).outbox, messenger = ScaffoldMessenger.of(context);
    final sent = await box.add(
      Observation(
        clientId: Outbox.newId(), playerId: _player?.id, playerName: _name!, matchLabel: _trimmed(_match), seenAt: DateTime.now(), verdict: verdict,
        ratings: _ratings, note: _trimmed(_note), zones: _zones, place: _trimmed(_place), latitude: _position?.latitude, longitude: _position?.longitude,
        photoPath: _photo == null ? null : await box.keepPhoto(_photo!),
      ),
    );
    HapticFeedback.heavyImpact();
    if (!mounted) return;
    messenger.showSnackBar(SnackBar(content: Text(sent ? 'Observation envoyée. Elle est sur la fiche du joueur.' : 'Observation gardée dans le téléphone. Elle partira dès que le réseau revient.')));
    setState(() {
      _saving = false;
      _verdict = null; // nothing left to lose: the page may close
      _ratings = const {};
      _zones = const [];
      _photo = null;
      _note.clear();
    });
    if (context.canPop()) {
      context.pop();
    } else {
      context.go('/carnet');
    }
  }

  Future<void> _askToLeave() async {
    final leave = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Abandonner cette observation ?'),
        content: const Text('Ce que vous avez noté sera perdu.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Continuer à noter')),
          TextButton(onPressed: () => Navigator.pop(context, true), child: Text('Abandonner', style: type(15, weight: 700, color: Night.down))),
        ],
      ),
    );
    if (leave == true && mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_started,
    onPopInvokedWithResult: (popped, _) {
      if (!popped) _askToLeave();
    },
    child: Scaffold(
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        leading: IconButton(tooltip: 'Fermer', icon: const Icon(Icons.close_rounded), onPressed: () => Navigator.of(context).maybePop()),
        title: Text(_name == null ? 'Qui observez-vous ?' : 'Observation', style: display(21)),
      ),
      body: _name == null
          ? PlayerSearch(autofocus: true, onPick: (p) {
              setState(() => _player = p);
              _askOthers();
            }, onUnknown: (name) => setState(() => _unknown = name))
          : _form(),
    ),
  );

  Widget _form() => SafeArea(
    top: false,
    child: ListView(
      padding: const EdgeInsets.fromLTRB(18, 4, 18, 24),
      children: [
        Row(
          children: [
            Avatar(face: (id: _player?.id, name: _name!), size: 68),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  StretchTitle(_name!, size: 30),
                  const SizedBox(height: 5),
                  Text(
                    _player == null ? 'Pas encore dans la base' : [f.role(_player!.role), ?_player!.club].where((s) => s.isNotEmpty).join(', '),
                    style: type(14.5, color: Night.muted),
                  ),
                ],
              ),
            ),
          ],
        ),
        if (widget.request?.question case final question?)
          Container(
            margin: const EdgeInsets.only(top: 20),
            padding: const EdgeInsets.only(left: 14),
            decoration: const BoxDecoration(border: Border(left: BorderSide(color: Night.accent, width: 3))),
            child: Text('${widget.request!.requester} veut savoir : $question', style: type(16, weight: 600, height: 1.4)),
          ),
        SectionTitle(
          'Vos notes',
          note: 'Tirez les coins de la forme, ou touchez un nom pour ajouter un point.'
              '${_others.voters == 0 ? '' : ' La moyenne de ${f.plural(_others.voters, 'avis', 'avis')} apparaît en bleu à chaque note donnée.'}',
        ),
        RadarInput(ratings: _ratings, others: _others.others, onChanged: (r) => setState(() => _ratings = r)),
        if (apart(_ratings, _others) case final words?)
          AnimatedSwitcher(
            duration: const Duration(milliseconds: 260),
            child: Text(words, key: ValueKey(words), textAlign: TextAlign.center, style: display(19, width: 100).copyWith(height: 1.15)),
          ),
        const SectionTitle('Où intervient-il ?', note: 'Touchez le terrain à chaque endroit où il joue. Il attaque vers la droite.'),
        ZonePitch(zones: _zones, onChanged: (z) => setState(() => _zones = z)),
        if (_zones.isNotEmpty) Align(alignment: Alignment.centerRight, child: TextButton(onPressed: () => setState(() => _zones = const []), child: const Text('Effacer les zones'))),
        const SectionTitle('Votre avis'),
        Row(
          children: [
            for (final v in Verdict.values)
              Expanded(
                child: Padding(
                  padding: EdgeInsets.only(left: v == Verdict.values.first ? 0 : 8),
                  child: Semantics(
                    inMutuallyExclusiveGroup: true,
                    checked: _verdict == v,
                    child: Material(
                      color: _verdict == v ? verdictColors[v] : Night.raised,
                      borderRadius: BorderRadius.circular(16),
                      clipBehavior: Clip.antiAlias,
                      child: InkWell(
                        onTap: () {
                          HapticFeedback.selectionClick();
                          setState(() => _verdict = v);
                        },
                        child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: 17, horizontal: 4),
                          child: Text(v.label, textAlign: TextAlign.center, style: type(14.5, weight: 780, color: _verdict == v ? Night.bg : Night.fg)),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
        const SectionTitle('Ce que vous avez vu'),
        TextField(
          controller: _note, minLines: 3, maxLines: 8, maxLength: 5000, textCapitalization: TextCapitalization.sentences,
          decoration: const InputDecoration(hintText: 'Première touche, jeu sans ballon, attitude…', counterText: ''),
          onChanged: (_) => setState(() {}),
        ),
        const SizedBox(height: 12),
        TextField(controller: _match, maxLength: 150, textCapitalization: TextCapitalization.words, decoration: const InputDecoration(labelText: 'Match', counterText: '')),
        const SizedBox(height: 12),
        TextField(controller: _place, maxLength: 150, textCapitalization: TextCapitalization.words, decoration: const InputDecoration(labelText: 'Stade', counterText: '')),
        const SizedBox(height: 14),
        if (_photo != null)
          Stack(
            children: [
              ClipRRect(borderRadius: BorderRadius.circular(18), child: AspectRatio(aspectRatio: 1.5, child: Image.memory(_photo!, fit: BoxFit.cover, semanticLabel: 'Votre photo'))),
              Positioned(
                top: 8, right: 8,
                child: IconButton(tooltip: 'Retirer la photo', style: IconButton.styleFrom(backgroundColor: Night.bg), onPressed: () => setState(() => _photo = null), icon: const Icon(Icons.delete_outline_rounded)),
              ),
            ],
          )
        else
          Row(
            children: [
              Expanded(child: OutlinedButton.icon(onPressed: () => _takePhoto(ImageSource.camera), icon: const Icon(Icons.photo_camera_outlined), label: const Text('Photo'))),
              const SizedBox(width: 10),
              Expanded(child: OutlinedButton.icon(onPressed: () => _takePhoto(ImageSource.gallery), icon: const Icon(Icons.photo_outlined), label: const Text('Galerie'))),
            ],
          ),
        const SizedBox(height: 10),
        OutlinedButton.icon(
          onPressed: _locating ? null : _locate,
          icon: Icon(_position == null ? Icons.place_outlined : Icons.check_rounded),
          label: Text(_locating ? 'Recherche de la position…' : _position == null ? 'Ajouter ma position' : 'Position ajoutée'),
        ),
        const SizedBox(height: 22),
        FilledButton(
          style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(60)),
          onPressed: _saving ? null : _save,
          child: Text(_saving ? 'Enregistrement…' : 'Enregistrer l’observation'),
        ),
      ],
    ),
  );
}

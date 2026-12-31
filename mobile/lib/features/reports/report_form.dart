import 'dart:convert';
import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:qnox_pdf_text/qnox_pdf_text.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import '../players/players_page.dart';
import 'reports.dart';

/// A part of a scouting report: what the scout looked at, and what they saw.
class ReportArea {
  const ReportArea({required this.key, required this.label, required this.hint, required this.placeholder});

  final String key, label, hint, placeholder;
}

/// The areas a scout can explore; each enabled one becomes a titled section of the report.
const reportAreas = [
  ReportArea(key: 'contexte', label: 'Contexte', hint: 'match, adversaire, minute, enjeu', placeholder: 'Ex. déplacement à Villarreal, 63e minute, match nul 1-1…'),
  ReportArea(key: 'balle', label: 'Avec le ballon', hint: 'actions, passes, dribbles, tirs', placeholder: 'Ce qu’il a fait balle au pied : actions décisives, justesse technique, choix.'),
  ReportArea(key: 'sans-ballon', label: 'Sans le ballon', hint: 'défense, pressing, duels', placeholder: 'Repositionnement, pressing, duels, impact défensif.'),
  ReportArea(key: 'tactique', label: 'Tactique', hint: 'lecture du jeu, placements', placeholder: 'Compréhension du jeu, liens avec les coéquipiers, ajustements.'),
  ReportArea(key: 'mental', label: 'Mental & attitude', hint: 'composure, communications', placeholder: 'Attitude, gestion de la pression, communications, leadership.'),
  ReportArea(key: 'physique', label: 'Physique', hint: 'vitesse, duels aériens, endurance', placeholder: 'Vitesse, puissance, jeu aérien, endurance.'),
  ReportArea(key: 'points-forts', label: 'Points forts', hint: 'ce qui a le plus marqué', placeholder: 'Les traits qui ont le plus marqué pendant la période observée.'),
  ReportArea(key: 'limites', label: 'Limites & à revoir', hint: 'ce qui a freiné sa perf', placeholder: 'Ce qui a limité sa performance, points à travailler.'),
  ReportArea(key: 'moments', label: 'Moments marquants', hint: 'citations et actions fortes', placeholder: 'Une action ou une phrase par ligne, préfixée par « pour la citer :\n« Il a demandé le ballon en permanence. »'),
  ReportArea(key: 'verdict', label: 'Verdict & suite', hint: 'évaluation, prochaine étape', placeholder: 'Votre évaluation et ce qu’il faut faire ensuite (revoir, suivre, intégrer).'),
  ReportArea(key: 'libre', label: 'Notes libres', hint: 'tout ce qui ne rentre pas ailleurs', placeholder: 'Observations libres, impressions, tout ce qui ne rentre pas dans les autres zones.'),
];

class ReportPreset {
  const ReportPreset({required this.key, required this.label, required this.title, required this.areas});

  final String key, label, title;
  final List<String> areas;
}

/// Presets pick a starting set of areas for the kind of note being written.
const reportPresets = [
  ReportPreset(key: 'match', label: 'Match observé', title: 'Compte rendu de match', areas: ['contexte', 'balle', 'sans-ballon', 'mental', 'moments', 'verdict']),
  ReportPreset(key: 'entrainement', label: 'Entraînement', title: 'Note d’entraînement', areas: ['contexte', 'physique', 'points-forts', 'limites', 'verdict']),
  ReportPreset(key: 'tournoi', label: 'Tournoi', title: 'Note de tournoi', areas: ['contexte', 'mental', 'moments', 'verdict']),
  ReportPreset(key: 'suivi', label: 'Suivi long terme', title: 'Suivi long terme', areas: ['points-forts', 'limites', 'verdict', 'libre']),
  ReportPreset(key: 'gardien', label: 'Rapport gardien', title: 'Rapport gardien', areas: ['contexte', 'balle', 'sans-ballon', 'physique', 'points-forts', 'limites', 'verdict']),
  ReportPreset(key: 'complet', label: 'Analyse complète', title: 'Analyse complète', areas: ['contexte', 'balle', 'sans-ballon', 'tactique', 'mental', 'physique', 'points-forts', 'limites', 'moments', 'verdict', 'libre']),
];

/// Older links used these preset keys.
const _presetAliases = {'analyse': 'complet', 'limites': 'suivi', 'jeune': 'suivi'};
const _maxShots = 6;
final _dataImage = RegExp(r'!\[[^\]]*\]\(\s*(data:image\/[^)\s]+)\s*\)');
final _dataImageLine = RegExp(r'!?\[[^\]]*\]\(\s*data:image\/[^)\s]+\s*\)');

/// Create or edit a scouting report, zone by zone or as free notes. Screenshots are embedded as data URLs, like on the site.
Future<ReportCreated?> showReportForm(BuildContext context, {int? playerId, ReportDetail? editing, String? modele}) => showModalBottomSheet<ReportCreated>(
  context: context,
  isScrollControlled: true,
  useSafeArea: true,
  useRootNavigator: true,
  builder: (_) => _ReportForm(playerId: playerId, editing: editing, modele: modele),
);

class _ReportForm extends StatefulWidget {
  const _ReportForm({this.playerId, this.editing, this.modele});

  final int? playerId;
  final ReportDetail? editing;
  final String? modele;

  @override
  State<_ReportForm> createState() => _ReportFormState();
}

class _ReportFormState extends State<_ReportForm> {
  late final _title = TextEditingController(text: widget.editing?.title ?? '');
  final _areas = <String, TextEditingController>{};
  final _shots = <String>[];
  Player? _player;
  String? _activePreset;
  String? _error;
  int? _playerId;
  bool _askedPlayer = false, _busy = false, _pdfBusy = false;

  @override
  void initState() {
    super.initState();
    final editing = widget.editing;
    _playerId = widget.playerId ?? editing?.playerId;
    if (editing != null) {
      _shots.addAll(_dataImage.allMatches(editing.body).map((m) => m.group(1)!).take(_maxShots));
      final text = editing.body.replaceAll(_dataImageLine, '').replaceAll(RegExp(r'\n{3,}'), '\n\n').trim();
      if (text.isNotEmpty) _areas['libre'] = TextEditingController(text: text);
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_askedPlayer || _playerId == null) return;
    _askedPlayer = true;
    final id = _playerId!;
    Services.of(context).api.kept<Json>('/players/$id').then((j) {
      if (!mounted) return;
      setState(() => _player = Player.fromJson(j));
      _prefillPreset();
    }).catchError((Object _) {});
  }

  @override
  void dispose() {
    _title.dispose();
    for (final c in _areas.values) {
      c.dispose();
    }
    super.dispose();
  }

  bool get _hasContent => _title.text.trim().isNotEmpty || _shots.isNotEmpty || _areas.values.any((c) => c.text.trim().isNotEmpty);

  void _prefillPreset() {
    if (widget.editing != null || _activePreset != null || _player == null) return;
    final wanted = _presetAliases[widget.modele] ?? widget.modele;
    if (wanted == null) return;
    final preset = reportPresets.where((p) => p.key == wanted).firstOrNull;
    if (preset == null) return;
    _applyPresetNow(preset);
  }

  void _applyPresetNow(ReportPreset preset) {
    for (final c in _areas.values) {
      c.dispose();
    }
    _areas.clear();
    for (final key in preset.areas) {
      _areas[key] = TextEditingController();
    }
    _title.text = '${preset.title} — ${_player?.name ?? 'équipe'}';
    _activePreset = preset.key;
    if (mounted) setState(() {});
  }

  Future<void> _applyPreset(ReportPreset preset) async {
    if (_hasContent && _activePreset == null) {
      final replace = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Remplacer les zones actuelles ?'),
          content: Text('Ce parcours remplace le titre et les zones déjà remplis pour « ${preset.label} ».'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Annuler')),
            TextButton(onPressed: () => Navigator.pop(context, true), child: const Text('Remplacer')),
          ],
        ),
      );
      if (replace != true || !mounted) return;
    }
    _applyPresetNow(preset);
  }

  void _toggleArea(String key) {
    setState(() {
      _activePreset = null;
      final existing = _areas.remove(key);
      if (existing == null) {
        _areas[key] = TextEditingController();
      } else {
        existing.dispose();
      }
    });
  }

  Future<void> _pickPlayer() async {
    final picked = await showModalBottomSheet<Player>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (sheet) => SizedBox(
        height: MediaQuery.sizeOf(sheet).height * 0.78,
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 10, 4),
              child: Row(
                children: [
                  Expanded(child: Text('Joueur observé', style: display(24))),
                  IconButton(tooltip: 'Fermer', onPressed: () => Navigator.pop(sheet), icon: const Icon(Icons.close_rounded)),
                ],
              ),
            ),
            Expanded(child: PlayerSearch(onPick: (p) => Navigator.pop(sheet, p))),
          ],
        ),
      ),
    );
    if (picked != null && mounted) {
      setState(() {
        _player = picked;
        _playerId = picked.id;
      });
      _prefillPreset();
    }
  }

  Future<void> _shot() async {
    if (_shots.length >= _maxShots) return;
    final file = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1200, maxHeight: 1200, imageQuality: 72);
    if (file == null || !mounted) return;
    final bytes = await file.readAsBytes();
    if (!mounted) return;
    setState(() => _shots.add('data:image/jpeg;base64,${base64Encode(bytes)}'));
  }

  Future<void> _importPdf() async {
    if (_pdfBusy) return;
    setState(() => _pdfBusy = true);
    try {
      final picked = await FilePicker.pickFile(type: FileType.custom, allowedExtensions: const ['pdf']);
      final path = picked?.path;
      if (path == null) return;
      final reader = QnoxPdfText();
      final pages = await reader.pageCount(path);
      final extracted = <String>[];
      for (var i = 0; i < pages; i++) {
        final line = (await reader.extractPageText(path, i)).replaceAll(RegExp(r'\s+'), ' ').trim();
        if (line.isNotEmpty) extracted.add(line);
      }
      final text = extracted.join('\n\n');
      if (!mounted) return;
      if (text.isEmpty) {
        toast(context, 'Aucun texte trouvé dans ce PDF (scan sans couche texte ?).');
        return;
      }
      setState(() {
        _activePreset = null;
        final existing = _areas.putIfAbsent('libre', TextEditingController.new);
        existing.text = existing.text.trim().isEmpty ? text : '${existing.text.replaceFirst(RegExp(r'\s+$'), '')}\n\n$text';
      });
      toast(context, '${f.plural(pages, 'page importée', 'pages importées')} : structurée dans « Notes libres », déplacez-la si besoin.');
    } catch (_) {
      if (mounted) toast(context, 'Ce PDF n’a pas pu être lu.');
    } finally {
      if (mounted) setState(() => _pdfBusy = false);
    }
  }

  String _body() {
    final blocks = <String>[];
    for (final a in reportAreas) {
      final text = _areas[a.key]?.text.trim() ?? '';
      if (text.isNotEmpty) blocks.add('${a.label}\n\n$text');
    }
    if (_shots.isNotEmpty) blocks.add('Captures\n\n${_shots.map((u) => '![Capture]($u)').join('\n')}');
    return blocks.join('\n\n');
  }

  Future<void> _save() async {
    final title = _title.text.trim(), body = _body();
    if (title.isEmpty || body.isEmpty) {
      setState(() => _error = 'Donnez un titre et remplissez au moins une zone.');
      return;
    }
    if (body.length > 50000) {
      setState(() => _error = 'Le rapport dépasse 50 000 caractères, allégez-le.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final api = Services.of(context).api, editing = widget.editing;
    try {
      final created = editing == null
          ? await createReport(api, title: title, body: body, playerId: _player?.id ?? _playerId)
          : await updateReport(api, editing.id, title: title, body: body, playerId: _player?.id ?? _playerId ?? editing.playerId);
      if (mounted) Navigator.pop(context, created);
    } on ApiError catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = e.message;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final editing = widget.editing;
    final player = _player;
    final body = _body();
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SizedBox(
        height: MediaQuery.sizeOf(context).height * 0.9,
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 10, 4),
              child: Row(
                children: [
                  Expanded(child: Text(editing == null ? 'Écrire un rapport' : 'Modifier le rapport', style: display(24))),
                  IconButton(tooltip: 'Fermer', onPressed: _busy ? null : () => Navigator.pop(context), icon: const Icon(Icons.close_rounded)),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 4, 20, 16),
                children: [
                  if (editing == null) ...[
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text('Parcours :', style: type(12.5, color: Night.muted)),
                        for (final preset in reportPresets)
                          ChoiceChip(
                            label: Text(preset.label),
                            selected: _activePreset == preset.key,
                            showCheckmark: false,
                            onSelected: (_) => _applyPreset(preset),
                            labelStyle: type(12.5, weight: 700, color: _activePreset == preset.key ? Night.bg : Night.fg),
                            selectedColor: Night.accent,
                            backgroundColor: Night.mist,
                            side: BorderSide.none,
                            shape: const StadiumBorder(),
                            visualDensity: VisualDensity.compact,
                          ),
                      ],
                    ),
                    const SizedBox(height: 12),
                  ],
                  if (player != null)
                    Container(
                      padding: const EdgeInsets.fromLTRB(10, 8, 8, 8),
                      decoration: BoxDecoration(color: Night.mist, borderRadius: BorderRadius.circular(14)),
                      child: Row(
                        children: [
                          Avatar(face: (id: player.id, name: player.name), size: 44),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(player.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(15, weight: 760)),
                                Text([f.role(player.role), ?player.club].where((s) => s.isNotEmpty).join(', '), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(12.5, color: Night.muted)),
                              ],
                            ),
                          ),
                          if (editing == null) TextButton(onPressed: _pickPlayer, child: const Text('Changer')),
                        ],
                      ),
                    )
                  else
                    OutlinedButton.icon(
                      onPressed: _pickPlayer,
                      icon: const Icon(Icons.person_search_rounded, size: 18),
                      label: const Text('Joueur observé (facultatif)'),
                      style: OutlinedButton.styleFrom(alignment: Alignment.centerLeft),
                    ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _title,
                    maxLength: 200,
                    onChanged: (_) => setState(() {}),
                    decoration: const InputDecoration(labelText: 'Titre', hintText: 'Ex. Analyse du match du 12 octobre'),
                  ),
                  const SizedBox(height: 4),
                  Text('Zones à explorer', style: type(13, weight: 700, color: Night.muted)),
                  const SizedBox(height: 2),
                  Text('Cochez les aspects à couvrir : chacun devient une section du rapport.', style: type(12.5, color: Night.muted)),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      for (final area in reportAreas)
                        FilterChip(
                          label: Text(area.label),
                          selected: _areas.containsKey(area.key),
                          showCheckmark: false,
                          onSelected: (_) => _toggleArea(area.key),
                          labelStyle: type(12.5, weight: 700, color: _areas.containsKey(area.key) ? Night.fg : Night.muted),
                          selectedColor: Night.accent.withValues(alpha: 0.15),
                          backgroundColor: Colors.transparent,
                          side: BorderSide(color: _areas.containsKey(area.key) ? Night.accent : Night.line.withValues(alpha: 0.35)),
                          shape: const StadiumBorder(),
                          visualDensity: VisualDensity.compact,
                        ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  for (final area in reportAreas.where((a) => _areas.containsKey(a.key))) ...[
                    Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.fromLTRB(12, 10, 12, 4),
                      decoration: BoxDecoration(
                        color: Night.mist.withValues(alpha: 0.3),
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: Night.line.withValues(alpha: 0.25)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.baseline,
                            textBaseline: TextBaseline.alphabetic,
                            children: [
                              Expanded(child: Text(area.label.toUpperCase(), style: type(11.5, weight: 800, color: Night.muted, spacing: 0.8))),
                              Text(area.hint, style: type(11.5, color: Night.muted)),
                            ],
                          ),
                          TextField(
                            controller: _areas[area.key],
                            minLines: 2,
                            maxLines: 6,
                            maxLength: 20000,
                            onChanged: (_) {
                              if (_activePreset != null) setState(() => _activePreset = null);
                            },
                            style: type(14.5, height: 1.45),
                            decoration: InputDecoration(
                              hintText: area.placeholder,
                              counterText: '',
                              filled: false,
                              border: InputBorder.none,
                              enabledBorder: InputBorder.none,
                              focusedBorder: InputBorder.none,
                              contentPadding: const EdgeInsets.symmetric(vertical: 4),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                  Container(
                    padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
                    decoration: BoxDecoration(
                      color: Night.mist.withValues(alpha: 0.3),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: Night.line.withValues(alpha: 0.25)),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(child: Text('CAPTURES', style: type(11.5, weight: 800, color: Night.muted, spacing: 0.8))),
                            TextButton.icon(
                              onPressed: _shots.length >= _maxShots ? null : _shot,
                              icon: const Icon(Icons.add_rounded, size: 17),
                              label: const Text('Capture d’écran'),
                              style: TextButton.styleFrom(visualDensity: VisualDensity.compact, textStyle: type(12.5, weight: 700)),
                            ),
                          ],
                        ),
                        if (_shots.isNotEmpty)
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              for (final (i, shot) in _shots.indexed)
                                Stack(
                                  clipBehavior: Clip.none,
                                  children: [
                                    ClipRRect(
                                      borderRadius: BorderRadius.circular(10),
                                      child: Image.memory(dataImageBytes(shot) ?? Uint8List(0), width: 84, height: 60, fit: BoxFit.cover, errorBuilder: (_, _, _) => const SizedBox(width: 84, height: 60)),
                                    ),
                                    Positioned(
                                      right: -6,
                                      top: -6,
                                      child: InkWell(
                                        onTap: () => setState(() => _shots.removeAt(i)),
                                        child: Container(
                                          width: 22,
                                          height: 22,
                                          decoration: const BoxDecoration(color: Night.bg, shape: BoxShape.circle),
                                          child: const Icon(Icons.close_rounded, size: 14),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                            ],
                          ),
                        const SizedBox(height: 4),
                        Text('Jusqu’à $_maxShots captures, redimensionnées automatiquement. Elles illustrent le rapport sans être indexées par le Copilot.', style: type(11.5, color: Night.muted, height: 1.35)),
                      ],
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      TextButton.icon(
                        onPressed: _pdfBusy ? null : _importPdf,
                        icon: _pdfBusy
                            ? const SizedBox(width: 15, height: 15, child: CircularProgressIndicator(strokeWidth: 2, color: Night.accent))
                            : const Icon(Icons.file_download_outlined, size: 18),
                        label: Text(_pdfBusy ? 'Lecture du PDF…' : 'Importer un PDF'),
                        style: TextButton.styleFrom(minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 8), textStyle: type(13, weight: 700)),
                      ),
                      const Spacer(),
                      Text('${f.thousands(body.length)} / 50 000', style: type(12, color: Night.muted)),
                    ],
                  ),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Text('Indexé pour Copilot à l’enregistrement', style: type(11.5, color: Night.muted)),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 10),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: Night.down.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: Night.down.withValues(alpha: 0.4)),
                      ),
                      child: Text(_error!, style: type(13.5, height: 1.4)),
                    ),
                  ],
                ],
              ),
            ),
            SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
                child: Row(
                  children: [
                    Expanded(child: OutlinedButton(onPressed: _busy ? null : () => Navigator.pop(context), child: const Text('Annuler'))),
                    const SizedBox(width: 10),
                    Expanded(
                      flex: 2,
                      child: FilledButton(
                        onPressed: _busy ? null : _save,
                        child: Text(_busy ? 'Enregistrement…' : editing == null ? 'Enregistrer le rapport' : 'Enregistrer les modifications'),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

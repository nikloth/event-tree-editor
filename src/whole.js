// A whole interface from a few choices: the styles of every part of the game, the space inside its windows, and the places of its bars.
const Whole = (() => {
  /* What a group of styles gets. A color is a name, with how solid it is after the dot. r is for corners, edge for the width of the border: left, right, top, bottom. */
  const RULES = [
    ['bg:none tx:white line:none hov:accent.40 prs:accent.66 edge:0/0/0/0', 'menu menusel menuquit MenuItemDangerSelected'],
    ['bg:none line:none edge:0/0/0/0', 'rail'],
    ['bg:deep.8C line:none', 'header'],
    ['tx:white', 'title BodyStrong Display LabelTextStrong LargeStrong ValueStrong ProseStrong ProseTextStrong BodyTextStrong ValueTextStrong LargeTextStrong Value Title Heading Headline'],
    ['tx:text', 'body Large Figure FigureText OrderDetailText BodyText ValueText LargeText HeadingText TitleText NameText HeadlineText DisplayText HeroText'],
    ['tx:quiet2', 'quiet'],
    ['bg:white.0F tx:white line:none hov:accent.40 prs:accent.66 sel:accent.4D r:12', 'button CellButton'],
    ['bg:main.59 tx:white line:none hov:accent.8C prs:accent.A6 r:12', 'primary'],
    ['bg:red.1A tx:red2 line:none hov:red.4D prs:red.66 r:12', 'danger'],
    ['bg:white.0A tx:white line:none hov:accent.40 prs:accent.66 sel:accent.4D r:12', 'option'],
    ['bg:accent.4D tx:white line:none hov:accent.66 prs:accent.66 sel:accent.4D r:12', 'choice SetupNavSelected ChoiceSelectedAlert'],
    ['bg:white.14 tx:white line:white.40 r:12', 'input InputFigure'],
    ['bg:deep.EB line:white.1F', 'ContextOrderAction DropdownPopupQuiet HudDock HudDockHead MapNote MapNoteSelected'],
    ['bg:white.17 tx:white line:none hov:accent.3D prs:accent.59 sel:accent.47 sline:none r:10', 'FleetCombatControl ButtonSign ButtonQuiet'],
    ['line:white.1F r:12', 'Box BoxStrong'],
    ['bg:none tx:white line:none hov:accent.40 prs:accent.66 sel:accent.4D r:10', 'CloseButton'],
    ['bg:none line:none r:12', 'HeaderButtonDisabled CommandDisabled TabDisabled RowButtonDisabled'],
    ['bg:pane.F2 line:none r:12', 'Pane PaneOutline PaneGlass PaneRaised Card'],
    ['tx:text2', 'ProseText LabelText Prose Body'],
    ['bg:none line:none hov:accent.40 prs:accent.66 sel:accent.4D r:12', 'RowButton SetupTile CommandOk'],
    ['bg:accent.4D tx:white line:none hov:accent.66 prs:accent.66 sel:accent.4D sline:none r:12', 'RowButtonSelected SetupTileSelected ChoiceSelectedInfo SetupTabSelected SetupChoiceSelected'],
    ['bg:none tx:white line:none hov:accent.40 prs:accent.66 sel:accent.4D r:12', 'SetupNav Command SetupTab'],
    ['bg:white.14 tx:white line:white.40', 'SetupSelect'],
    ['bg:none line:white.1A', 'StripTop Strip'],
    ['bg:none tx:white line:none hov:accent.40 prs:accent.66 sel:accent.4D sline:none r:12', 'CardChoice'],
    ['bg:white.0F tx:white line:none hov:accent.40 prs:accent.66 sel:accent.4D sline:none r:12', 'CardStill'],
    ['bg:back.F7 line:none r:18', 'Window'],
    ['bg:none line:white.12 hov:accent.26 prs:accent.66 sel:accent.4D', 'Row RowHover RowGroup GuideTopic LayerRow'],
    ['bg:well.F2 line:none r:12', 'Well CardHover SetupEmblem'],
    ['bg:accent.47 tx:white line:none hov:accent.66 prs:accent.66 sel:accent.4D sline:none r:10', 'CardSelected'],
    ['bg:accent.4D tx:white line:none hov:accent.66 prs:accent.66 sel:accent.4D sline:none', 'OptionPicked RowSelected RowActive RowGroupSelected RailSelected SaveRowSelected SetupSlotSelected'],
    ['bg:white.0F line:none', 'OptionClosed SwitchOff ToggleDisabled DropdownQuietDisabled DropdownDisabled SystemToggleOff'],
    ['bg:white.0F line:none sline:none', 'OptionClosedPicked'],
    ['bg:deep.B3 line:none hov:lift.E6 tx:accent sline:none r:12', 'ButtonAmber'],
    ['bg:white.0F line:none r:12', 'ButtonDisabled CellButtonDisabled'],
    ['bg:white.0F line:none hov:accent.40 prs:accent.66 sel:accent.4D r:12', 'ButtonOk'],
    ['bg:white.0F line:none hov:accent.40 prs:accent.66 sel:accent.4D', 'CellTag MapChipUnknown'],
    ['bg:white.0F line:none hov:accent.40 prs:accent.66 sel:accent.4D tx:accent', 'CellTagAmber CellTagInfo CommsNew DiplomacyEdgeTabPending'],
    ['bg:deep.B3 line:none', 'DropdownQuiet HudMapPlate'],
    ['bg:none tx:quiet line:none hov:accent.1F prs:accent.66 sel:accent.14 sline:accent r:0 edge:0/0/0/2', 'Tab'],
    ['bg:accent.14 tx:white line:accent hov:accent.1F prs:accent.66 sel:accent.14 sline:accent r:0 edge:0/0/0/2', 'TabSelected'],
    ['bg:accent.47 tx:white line:none hov:accent.66 prs:accent.66 sel:accent.4D r:10', 'ChoiceSelectedText'],
    ['bg:field.F2 line:white.4D r:10', 'ShipNameInput Input Dropdown'],
    ['bg:deep.B3 line:none hov:lift.E6 r:12', 'MapChip HudMenu'],
    ['bg:white.0D tx:text3 line:none hov:accent.40 prs:accent.66 sel:accent.4D sline:none r:10', 'Step'],
    ['bg:white.0A line:none r:12', 'StepDisabled ChoiceDisabled SetupChoiceOff'],
    ['bg:back.EB line:none', 'HudBar HudBarBottom HudChip HudRail HudRailEnd'],
    ['bg:tip.F7 line:white.26 r:12', 'Tooltip'],
    ['bg:deep.EB line:white.1F sline:accent r:14', 'TutorialTip NoticeInfo'],
    ['bg:deep.EB line:white.1F r:14', 'TooltipRow DropdownPopup NoticeText NoticeOk NoticeAlert'],
    ['bg:white.0F line:none hov:accent.40 prs:accent.66 sel:accent.4D tx:accent sline:none r:12', 'ButtonInfo'],
    ['bg:none line:none hov:accent.40 prs:accent.66 sel:accent.4D tx:accent r:12', 'ButtonLink RowButtonAmber'],
    ['bg:accent.47 line:none hov:accent.66 prs:accent.66 sel:accent.4D r:10 tx:green', 'ChoiceSelectedOk'],
    ['bg:accent.4D tx:white line:none hov:accent.66 prs:accent.66 sel:accent.4D', 'GuideTopicSelected DiplomacyEdgeTabSelected'],
    ['bg:deep.B3 line:none hov:lift.E6 tx:accent', 'HudMenuOpen'],
    ['bg:none line:white.12 hov:accent.26 prs:accent.66 sel:accent.4D tx:accent', 'LayerRowOn'],
    ['bg:none line:white.14 hov:accent.40 prs:accent.66 sel:accent.4D', 'SaveRow SetupRowHit SwitchOn SystemToggleOn ToggleOn TogglePending SwitchFixed'],
    ['bg:white.17 line:none hov:accent.3D prs:accent.59 sel:accent.47 r:10', 'ToggleOff Button HeaderButton CardAction'],
    ['bg:deep.B3 line:none hov:lift.E6', 'OpsChipEnd'],
    ['bg:white.0F tx:white line:none hov:accent.40 prs:accent.66 sel:accent.4D', 'DiplomacyEdgeTab'],
    ['bg:setup.E0 line:none r:14', 'SetupPanel SetupCard'],
    ['bg:deep.99 line:none', 'SetupRail SetupFooter'],
    ['bg:white.0D tx:text3 line:none hov:accent.40 prs:accent.66 sel:accent.4D r:10', 'SetupChoice'],
    ['bg:accent.26 tx:text4 line:none r:12', 'SetupChoiceOffSelected'],
    ['bg:white.0A line:none hov:accent.40 prs:accent.66 sel:accent.4D sline:none r:12', 'SetupChoiceAmber'],
    ['bg:white.17 tx:white line:none hov:accent.3D prs:accent.59 sel:accent.47 r:10', 'SetupSlot'],
    ['bg:field.F2 tx:white line:white.4D r:10', 'FleetInput MarketInput'],
    ['line:accent.5E sline:accent.5E r:12', 'ResearchTreeButton'],
    ['tx:accent', 'BodyAmber DisplayAmber LabelAmber LabelAmberStrong LabelInfo HoverPopupHeading HoverPopupAccent HeroAmber HeroInfo LargeAmberStrong ValueAmber LabelInfoStrong ProseAmber BodyAmberStrong BodyInfoStrong FigureAmber ValueAmberStrong ProseInfo ProseAmberStrong ProseInfoStrong BodyInfo HeadingAmber LargeInfo LoadingChip LoadingEyebrow MenuTagline ValueInfo HeadlineAmber CountBadge ValueInfoStrong LargeAmber LargeInfoStrong FigureInfo HeadingInfo TitleAmber TitleInfo NameAmber NameInfo HeadlineInfo DisplayInfo'],
    ['bg:accent line:accent sel:accent sline:accent', 'ConvictionExtreme'],
    ['tx:accent line:accent sline:accent', 'ConvictionHeld DevChoiceSelected ContactChipInfo'],
    ['sel:accent bg:white.24', 'MeterAmber MeterInfo'],
    ['bg:accent.12 line:accent sel:accent.12 sline:accent hov:accent.12', 'DragBox'],
    ['line:accent sline:accent', 'VictoryRowHighlight OptionOn OptionOnPicked RowUnstableSelected DevWindow LoadingTag OrderRowHover WarBadgeExhausted ResearchNodeResearching'],
    ['sel:accent', 'FleetMeterPlanned FleetMeterExtra MeterAmberDim'],
    ['bg:accent sel:accent hov:accent', 'FillAmber FillInfo MeterVersus HudBadge LoadingFocus RuleAmber'],
    ['tx:accent line:accent sline:accent r:10', 'AlertChipAmber AlertChipInfo'],
    ['line:accent sline:accent r:12', 'BoxAmber'],
    ['bg:accent line:accent sel:accent sline:accent hov:accent r:12', 'DevButtonPrimary'],
    ['bg:accent sel:accent hov:accent r:12', 'DevTabSelected'],
    ['bg:accent', 'LoadingLaneCharting'],
    ['line:accent r:12', 'BoxInfo'],
    ['bg:accent line:accent sel:accent', 'CardActionPrimary MapChipHover'],
    ['tx:accent line:accent', 'MapLabelSelected'],
    ['line:accent.BF sline:accent.BF', 'ResearchNodeAvailable'],
    ['line:none', 'HudCell HudCellLeft'],
    ['bg:back.D9 line:white.1A edge:0/0/0/1', 'Header'],
    ['bg:white.1A', 'Rule'],
    ['tx:quiet', 'Label LabelStrong LabelMutedStrong ProseMuted BodyMuted LargeMuted'],
    ['bg:main.59 tx:white line:none hov:accent.8C prs:accent.A6 r:10', 'ButtonPrimary'],
    ['bg:red.24 tx:red3 hov:red.59 r:10', 'ButtonDanger CommandDanger'],
    ['bg:white.0D tx:text3 r:10', 'Choice'],
    ['bg:accent.47 r:10', 'ChoiceSelected'],
    ['bg:white.24', 'MeterText MeterOk MeterAlert MeterMuted'],
    ['r:12', 'BoxOk BoxAlert'],
    ['r:10', 'AlertChip AlertChipOk AlertChipAlert'],
    ['bg:alarm tx:white line:none hov:alarm2 prs:alarm2 sel:alarm sline:none r:10', 'ButtonDangerConfirm'],
    ['bg:white.17 tx:red3 line:none hov:red.4D prs:red.66 r:10', 'HeaderButtonAlert'],
  ];
  const SPACE = {
    flat: 'ShipDesigner ship_designer_window',
    gap10: 'ShipDesigner ship_designer_left ship_designer_right; FleetInspector window_fleet_selection; UnitInspector window_unit_selection; Biosecurity bio_window bio_head bio_status_column; CampaignComms comms_window; Commerce commerce_content; CommerceContract contract_window contract_left contract_right; DefenseStationInspector window_station_selection; DiplomacyInstitutions institutions_side; DiplomacyNegotiation neg_catalog neg_editor; ElectionWindow election_window; Embassy diplomacy_directive_left diplomacy_inbox_left; EmpireComms comms_info; ExpansionPlanner expansion_window; FleetCombat fleet_combat_window; FleetManagement fleet_body fleet_side fleet_center; FleetRefit fleet_refit_window fleet_refit_review fleet_refit_side; GalacticMarket galactic_market_window market_membership_side; GroundInvasion invasion_selectors invasion_orders; Logistics logistics_center; MarketCharterView founding_stages founding_side; Megastructure mega_window mega_center_0 mega_center_1; ObserverWar observer_war_plans; Operations ops_center; PlanetaryGun gun_window; SetupNameRow names',
    box: 'FleetInspector fleet_previous fleet_next; UnitInspector unit_previous unit_next; StationInspector station_previous station_next station_tab_0 station_tab_1 station_tab_2 station_tab_3 station_tab_4 station_action_0 station_action_1 station_action_2 station_action_3 station_action_4 station_action_5 station_action_6 station_action_7 station_action_8 station_action_9 station_action_prev station_action_next; Multiplayer CANCEL',
    gap6: 'Multiplayer mp_header; CommandGuide guide_header; Contacts contacts_feature_head; Mods mods_header; Operations ops_header',
    gap2: 'About about_window; EmpireCreator empire_creator_overlay creator_header creator_body; InGameSettings game_settings_window game_settings_font game_settings_autosave game_settings_tutorial game_settings_invert_x game_settings_invert_y game_settings_edge_enabled settings_quality settings_fullscreen settings_vsync settings_fxaa settings_msaa settings_skip_launcher settings_bloom settings_dof settings_shadows settings_ao settings_gtao settings_ssr settings_grain settings_galaxy_backdrop settings_system_backdrop settings_texture_detail settings_taa settings_motionblur settings_ssgi; Settings settings_body settings_quality settings_fullscreen settings_vsync settings_fxaa settings_skip_launcher settings_msaa settings_tutorial settings_font settings_texture_detail settings_shadows settings_ao settings_bloom settings_dof settings_taa settings_ssr settings_gtao settings_ssgi settings_motionblur settings_grain settings_galaxy_backdrop settings_system_backdrop',
    pad10: 'AssetTradeView asset_panes; AssetTradeWindow asset_panes; Biosecurity bio_body; CommandGuide guide_layout; Commerce commerce_workspace; CommerceContract contract_body; CommerceDeliveriesView commerce_routes_panes; CommercePolicyView commerce_policy_view policy_panes; Contacts contacts_body; DiplomacyInstitutions institutions_view; DiplomacyNegotiation diplomacy_negotiation_scroll; DiplomacyPeace peace_window peace_page_scroll; DiplomaticAgreements diplomatic_agreement_scroll; ElectionWindow election_candidates; Embassy diplomacy_review_page; EmpireComms comms_right; Espionage espionage_body; ExpansionPlanner expansion_body; FederationProjects fedproject_window fedproject_body; FleetRefit fleet_refit_body; GalacticMarket market_page_0 market_page_1 market_page_2 market_page_3; GroundInvasion invasion_forces; InternalCommerceView internal_market_view internal_panes; LoadGame load_body; Logistics logistics_body; MarketCharterView founding_main; Megastructure mega_body; Minefield mine_body; Mods mods_body; ObserverWar observer_war_body; Operations ops_tactical_layout ops_regions; PeacePayments obligation_page_scroll; PlanetInspector planet_hero_top; SituationLog situation_body situation_detail_columns; StoryWindow story_window_body; SubjectContracts subjectcontract_body; TransmissionReport report_window; Victory victory_body; WarSupport war_support_body',
    gap4: 'CommercePolicyView policy_modes; Espionage espionage_approach_choices; FederationProjects fedproject_tabs fedproject_scales; GalacticMarket market_resources market_sides; InternalCommerceView internal_direction; Logistics logistics_modes; Megastructure mega_districts_row; Mods mods_publish_visibility; PlanetaryGun gun_modes; SteamCreateLobby steam_create_visibility steam_create_capacity; SubjectContracts subjectcontract_tabs subjectcontract_decisions',
  };
  const FIELD = { bg: 'Background', tx: 'Text', line: 'Border', hov: 'Hover', prs: 'Pressed', sel: 'Selected', sline: 'Selected border' }, MENU = ['rail', 'menu', 'menusel', 'menuquit', 'MenuItemDangerSelected'];
  const COVER = 'CoalitionMemberRow war_member_row; CoalitionPairRow war_pair_row; DeveloperProfileRow developer_profile_row; DiplomacyDirectiveFact diplomacy_fact_row; DiplomacyPeaceLine peace_line_row; DiplomacyWarRow diplomacy_war_row; FederationProjectHistory fedproject_history_row; FederationProjectMember fedproject_member_row; FleetRefitGroup fleet_refit_group_row; FleetRefitYard fleet_refit_yard_row; GamePlayerRow player_row; InstitutionLine institutions_line_row; InstitutionMember institutions_member_row; MarketBookRow market_level_row; MarketHistoryRow market_history_row; MarketMemberRow market_member_row; PlanetQueueRow planet_queue_row; PlanetTroopCarrierRow planet_troop_carrier_row; SituationFinding situation_finding; TradeDraftLine bilateral_proposal_line; TradeItem bilateral_item; TradeReviewLine bilateral_review_line; VictoryStanding victory_standing_row; OperationReportRow ops_info_row; SituationListRow situation_row_head',
    BARE = 'ChangelogBlock note_text; FleetInspector fleet_selection_count; OutlinerSection section_note_label section_note_value; OutlinerStationGroup station_group_note_label station_group_note_value; OutlinerUnitGroup section_note_label section_note_value; StationInspector station_title station_subtitle station_selection_count station_condition_0_value station_condition_1_value station_condition_2_value station_metric_0 station_metric_1 station_metric_2 station_metric_3 station_metric_4 station_metric_5 station_metric_6 station_metric_7 station_metric_8 station_metric_9 station_action_page station_notice; UnitInspector unit_selection_count';
  const START = { back: '#0A0F16', solid: 97, round: 18, space: true, menu: true }, HEX = /^#[0-9a-f]{6}$/i;
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), hex = l => '#' + l.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('').toUpperCase(), mix = (a, b, n) => hex(rgb(a).map((v, i) => v * (1 - n) + rgb(b)[i] * n));
  const light = c => { const [r, g, b] = rgb(c).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; }, contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  /* The texts are light, so a light background is made darker until every text on it can be read. */
  const darkEnough = c => { let n = 0, b = c; while (n < 1 && contrast('#A3B5C4', mix(b, '#FFFFFF', .09)) < 5.5) b = mix(c, '#000000', n += .05); return b; };
  /* The accent also writes texts, so there it is made lighter until it can be read. */
  const colors = o => {
    const back = darkEnough(HEX.test(o.back || '') ? o.back : START.back), accent = HEX.test(o.accent || '') ? o.accent.toUpperCase() : '#99C1F1'; let ink = accent; for (let n = .1; n < 1 && contrast(ink, mix(back, accent, .07)) < 4.5; n += .1) ink = mix(accent, '#FFFFFF', n);
    /* The main button is a third accent over the panel, and its white text has to be readable. */
    let main = accent; for (let n = .05; n < 1 && contrast('#FFFFFF', mix(mix(back, accent, .07), main, .35)) < 4.5; n += .05) main = mix(accent, '#000000', n);
    /* Scrollbars are halfway to the accent, and lighter when they would be hard to see on a panel. */
    let bar = mix(back, ink, .5); for (let n = .6; n < 1.01 && contrast(bar, mix(back, accent, .07)) < 2.8; n += .1) bar = mix(back, ink, Math.min(1, n));
    return { accent, main, ink, back, bar, white: '#FFFFFF', deep: mix(back, '#000000', .4), pane: mix(back, accent, .07), setup: mix(back, accent, .045), well: mix(back, accent, .03), tip: mix(back, accent, .1), field: mix(back, '#000000', .45), lift: mix(back, accent, .25), bright: mix(accent, '#FFFFFF', .33), dim: mix(accent, '#000000', .15),
      on: contrast(accent, '#FFFFFF') > contrast(accent, mix(back, '#000000', .2)) ? '#FFFFFF' : mix(back, accent, .04), text: '#F2F6F9', text2: '#E6EDF3', text3: '#C6D3DE', text4: '#D5E0EA', quiet: '#A3B5C4', quiet2: '#B4C2CC', red: '#E6473F', red2: '#FF7A72', red3: '#FF8F88', alarm: '#7A2F35', alarm2: '#8E3940', green: '#8BE0AC' };
  };
  /* Everything the choices lead to: { styles, win }. */
  function make(o) {
    const c = colors(o), k = (o.round ?? START.round) / START.round, solid = Math.round(Math.min(100, Math.max(50, o.solid ?? START.solid)) * 2.55).toString(16).toUpperCase().padStart(2, '0'), styles = {}, win = {};
    for (const [rule, names] of RULES) for (const n of names.split(' ')) {
      if (!o.menu && MENU.includes(n)) continue; const s = styles[n] = {};
      for (const t of rule.split(' ')) { const [f, v] = t.split(':'); if (f === 'r') s.Round = Math.round(Number(v) * k); else if (f === 'edge') s.EdgeBorder = v.split('/').map(Number); else { const [name, a] = v.split('.'); s[FIELD[f]] = name === 'none' ? '#00000000' : c[f === 'tx' && name === 'accent' ? 'ink' : name] + (n === 'Window' && f === 'bg' ? (solid === 'FF' ? '' : solid) : a || ''); } }
    }
    for (const [kind, l] of Object.entries(SPACE)) {
      const n = Number(/\d+$/.exec(kind)?.[0]), pad = /^pad/.test(kind); if (n && !o.space) continue;
      for (const w of l.split('; ')) { const [f, ...parts] = w.split(' '); for (const e of parts) (win[f] = win[f] || {})[e] = n ? { ChildGap: n, ...(pad ? { PadTop: n, PadRight: n, PadBottom: n, PadLeft: n } : {}) } : { Line: 0, ...(kind === 'box' ? { Round: Math.round(10 * k) } : {}) }; }
    }
    // ORION puts gray behind these rows, which start hidden and can't be clicked. A solid background in the color of the panel covers it.
    for (const l of COVER.split('; ')) { const [w, ...parts] = l.split(' '); for (const n of parts) (win[w] = win[w] || {})[n] = { ...win[w][n], Background: c.pane }; }
    // These texts don't say that they have no background, and then ORION makes it gray.
    for (const l of BARE.split('; ')) { const [w, ...parts] = l.split(' '); for (const n of parts) (win[w] = win[w] || {})[n] = { ...win[w][n], BgA: 0 }; }
    // The planet window has a picture at the top. What lies on it gets a dark panel, and the buttons share one, without boxes of their own. The row under the picture is square, so the picture doesn't show at its corners.
    const planet = win.PlanetInspector = win.PlanetInspector || {}, panel = { Background: c.pane + 'E6', Round: Math.round(12 * k) }, put = (n, v) => { planet[n] = { ...planet[n], ...v }; };
    put('planet_nameplate', panel); put('planet_buttons', { ...panel, ChildGap: 4, PadTop: 4, PadRight: 4, PadBottom: 4, PadLeft: 4 }); put('planet_glass', { Round: 0 });
    for (const n of ['planet_focus', 'planet_weapon', 'guide_context_planet_planet_window']) put(n, { Background: '#00000000' });
    // The station window has black boxes of its own, without a style. Three of them become cards, and the rows on the window get its color. The units and fleets have one such row, for when more than one is selected.
    const own = (w, names, v) => { for (const n of names.split(' ')) (win[w] = win[w] || {})[n] = { ...win[w][n], ...v }; }, ST = 'StationInspector', nums = (name, n) => Array.from({ length: n }, (_, i) => name + i).join(' '), inside = (y, x) => ({ PadTop: y, PadRight: x, PadBottom: y, PadLeft: x });
    own(ST, 'station_identity_row station_conditions station_values', { Background: c.pane, Round: Math.round(12 * k) }); own(ST, 'station_identity ' + nums('station_condition_', 3), { Background: c.pane }); own(ST, 'station_title', { TextColor: c.white });
    if (o.space) { own(ST, 'station_inspector', { ChildGap: 8 }); own(ST, 'station_identity_row', { ChildGap: 12, ...inside(10, 12) }); own(ST, 'station_conditions', inside(6, 12)); own(ST, 'station_values', inside(6, 8)); }
    for (const [w, rows, buttons] of [[ST, 'station_target_pages station_tabs station_actions station_action_pages ' + nums('station_buttons_', 5), 'station_previous station_next station_action_prev station_action_next ' + nums('station_tab_', 5) + ' ' + nums('station_action_', 10)], ['UnitInspector', 'unit_target_pages', 'unit_previous unit_next'], ['FleetInspector', 'fleet_target_pages', 'fleet_previous fleet_next']]) { own(w, rows, { Background: c.back }); own(w, buttons, { Background: '#FFFFFF17' }); }
    // The buttons at the top of a window are as high as the row. With some air around them they don't touch its edges.
    if (o.space) for (const [air, l] of Object.entries({ 4: 'About about_header; AssetTradeWindow asset_trade_header; Biosecurity bio_header; CampaignComms comms_header; CommandGuide guide_header; Commerce commerce_header; CommerceContract contract_header; CommercePolicyWindow policy_header; CommerceRoutesWindow commerce_routes_header; DomesticMarket internal_market_header; ElectionWindow election_header; EmpireComms comms_header; EmpireCreator creator_picker_header; ExpansionPlanner expansion_header; FleetManagement fleet_header; FleetRefit fleet_refit_header; GalacticMarket galactic_market_header; GroundInvasion invasion_header; LanHostingSetup lan_setup_header; LoadGame load_header; Logistics logistics_header; MarketCharter market_founding_header; Megastructure mega_header; Minefield mine_header; Mods mods_header; MultiplayerDisconnect mp_disconnect_header; ObserverWar observer_header; Operations ops_header; PauseMenu pause_header; PlanetaryGun gun_header; ProblemReport report_header; ResearchSlots research_slots_header; Settings settings_header; ShipDesigner ship_designer_header; SituationLog situation_header; TransmissionReport report_frame_header; Victory victory_header',
      3: 'ClaimMap claim_map_header; DefenseStationInspector selection_panel_header; EmpireComms comms_review_header; FleetCombat combat_header; FleetInspector selection_panel_header; MapLayers overlay_header; SectorCreation sector_creation_header; SectorMapEditor sector_map_header; ShipParts ship_parts_header; StationInspector selection_panel_header; SystemOverview system_header; UnitInspector selection_panel_header', 8: 'ResearchCards research_header; StoryWindow story_window_header' })) for (const w of l.split('; ')) own(...w.split(' '), { PadTop: Number(air), PadRight: Number(air) + 2, PadBottom: Number(air) });
    // These two lie on the map without a window behind them, so what is on the map would show through.
    own('ShipDesigner', 'ship_designer_header ship_designer_left ship_designer_right', { Background: c.back }); own('ShipDesigner', 'ship_designer_footer', { Background: c.pane }); own('Operations', 'ops_header', { Background: c.back });
    // The name of the system you look at, a black square at the bottom of the map.
    own('SpeedControls', 'hud_system_plate', { Background: c.pane + 'E6', Round: Math.round(12 * k) });
    // The text at the upper left of the map: where you are is white and a bit larger, the kind of view before it stays quiet.
    own('NavigationBar', 'hud_map_strip', { HeightValue: 30 }); own('NavigationBar', 'hud_map_view', { TextColor: c.quiet }); own('NavigationBar', 'hud_map_layers', { TextColor: c.white, FontSize: 2.4286 });
    // These are gray to draw lines between their boxes. With space between the boxes that would be a gray strip.
    own('ResearchCard', 'card_art', { Background: '#00000000' }); // its square corners would cover the round ones of the row
    own('Biosecurity', 'bio_head', { Background: c.pane }); for (const l of 'AssetTradeView window_asset_trade; AssetTradeWindow asset_trade_body; CommerceDeliveriesView commerce_routes_view; CommercePolicyView commerce_policy_view; DiplomacyNegotiation window_diplomacy_negotiation; DiplomacyPeace peace_window; DiplomaticAgreements window_diplomatic_agreement; InternalCommerceView internal_market_view; MarketCharterView window_market_founding; PeacePayments obligation_window; WarSupport window_war_support'.split('; ')) own(...l.split(' '), { Background: c.back });
    // The headings between the buttons of the menu bar, which are gray on dark in the game.
    for (const [w, n] of [['NavigationBar', 'nav_group_map'], ['NavigationBar', 'nav_group_mgmt'], ['ShortcutStrip', 'nav_group_aux']]) Object.assign(win[w] = win[w] || {}, { [n]: { Background: c.accent + '26', Round: 0 }, [n + '_text']: { TextColor: c.white } });
    // These two rows touch the edge of the screen, so their ends are square like the bars around them.
    for (const [w, n] of [['ResourceBar', 'topbar_capacity_strip'], ['Outliner', 'outliner_footer']]) (win[w] = win[w] || {})[n] = { ...win[w][n], Round: 0 };
    return { styles, win };
  }
  /* Puts the choices into the interface. What you changed yourself since the last time stays: only a field that still has the old value gets the new one. */
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function turn(old, was, now) { const out = JSON.parse(JSON.stringify(old || {})); for (const n of new Set([...Object.keys(was), ...Object.keys(now)])) { const o = out[n] || {}, a = was[n] || {}, b = now[n] || {}; for (const f of new Set([...Object.keys(a), ...Object.keys(b)])) if (same(o[f], a[f])) { if (b[f] === undefined) delete o[f]; else o[f] = b[f]; } if (Object.keys(o).length) out[n] = o; else delete out[n]; } return out; }
  const pick = d => ({ ...d.whole, accent: d.accent, round: d.shape === 'square' ? 0 : d.round || 0 });
  function set(d, to) {
    const was = d.whole ? make({ ...d.whole }) : { styles: {}, win: {} }, first = !d.whole && to;
    if (first) { d.styles = {}; d.accent = d.accent || '#99C1F1'; d.round = d.shape === 'square' ? 0 : d.round || START.round; }
    const next = to ? { ...START, ...d.whole, ...to, accent: d.accent || '#99C1F1', round: pick(d).round } : null, now = next ? make(next) : { styles: {}, win: {} };
    d.styles = turn(d.styles, was.styles, now.styles); if (!Object.keys(d.styles).length) delete d.styles;
    const win = {}; for (const w of new Set([...Object.keys(d.win || {}), ...Object.keys(was.win), ...Object.keys(now.win)])) { const o = turn(d.win?.[w], was.win[w] || {}, now.win[w] || {}); if (Object.keys(o).length) win[w] = o; } if (Object.keys(win).length) d.win = win; else delete d.win;
    const menu = !!next?.menu, had = !!d.whole?.menu; if (menu !== had) { if (menu) { d.bare = d.nofade = true; d.menuText = '#FFFFFF'; } else { delete d.bare; delete d.nofade; if (d.menuText === '#FFFFFF') d.menuText = ''; } }
    const bar = d.whole ? colors(d.whole).bar : undefined; if ((d.scroll || undefined) === bar) { if (next) d.scroll = colors(next).bar; else delete d.scroll; }
    if (next) d.whole = next; else delete d.whole;
  }

  /* ---- the places of the bars on the galaxy map ----
     Each line: window, part, corner it is fixed to, and how far from there. The heights of the bars: 61 for the resources, 33 for the time. */
  const RES = 61, TIME = 33, SLIM = 26, HUD = [
    ['NavigationBar', 'bottombar_', 0, 0, 61], ['NavigationBar', 'hud_map_strip', 0, 65, 0, 'in'], ['ShortcutStrip', 'left_side_bar', 6, 0, -33], ['Outliner', 'main_sidebar_right', 2, 0, 61],
    ['StoryTray', 'story_tray', 0, 73, 128], ['TransmissionHud', 'notification_strip', 0, 73, 128], ['TransmissionHud', 'notification_cards', 2, -333, 69], ['AutosaveNotice', 'autosave_notice', 1, 0, 69], ['WarExhaustionHud', 'war_exhaustion_hud', 0, 370, 62], ['SystemOverview', 'system_overview', 2, -333, 69], ['DeveloperFpsCounter', 'developer_fps_counter', 2, -333, 69],
    ['MapLayers', 'galaxy_overlay_panel', 0, 73, 93], ['ClaimMap', 'claim_map_tool', 0, 73, 93], ['SectorCreation', 'sector_creation', 0, 73, 93], ['SectorMapEditor', 'sector_map_editor', 0, 73, 93], ['CampaignComms', 'comms_window', 0, 73, 219], ['TransmissionReport', 'notification_report', 0, 73, 219], ['ResearchSlots', 'research_slots_window', 0, 73, 219], ['PlanetaryGun', 'gun_window', 0, 73, 219],
    ['FleetInspector', 'window_fleet_selection', 6, 73, -41], ['UnitInspector', 'window_unit_selection', 6, 73, -41], ['DefenseStationInspector', 'window_station_selection', 6, 73, -41], ['StationInspector', 'station_inspector', 6, 76, -82], ['FleetCombat', 'fleet_combat_overlay', 6, 600, -12], ['GameChat', 'game_chat_window', 8, -8, -41], ['GamePlayers', 'game_players_window', 8, -456, -41],
  ];
  // Large windows stand in the middle of the screen, on a layer as large as the screen. With UI scale 120% that is 1600 by 900, and most are 1504 by 820. So 80 is all the room there is, and 34 is just enough to stay clear of the menu.
  const LARGE = 'AssetTradeWindow asset_trade_overlay; Biosecurity bio_overlay; CommandGuide guide_overlay; Commerce commerce_overlay; CommerceContract contract_overlay; CommercePolicyWindow policy_overlay; CommerceRoutesWindow commerce_routes_overlay; Contacts contacts_overlay; DomesticMarket internal_market_overlay; ElectionWindow election_overlay; EmpireComms comms_overlay; EmpireGovernment empire_overlay; ExpansionPlanner expansion_overlay; FleetManagement fleet_overlay; FleetRefit fleet_refit_overlay; GalacticMarket galactic_market_overlay; GroundInvasion invasion_overlay; InGameSettings window_in_game_settings; Logistics logistics_overlay; MarketCharter market_founding_overlay; Megastructure mega_overlay; Minefield mine_overlay; ObserverWar observer_overlay; PauseMenu pause_menu_overlay; PlanetInspector window_planet; ResearchCards research_overlay; ShipDesigner window_ship_designer; SituationLog situation_overlay; Victory victory_overlay'.split('; ').map(l => l.split(' ')), BESIDE = 34, FREE = 80;
  const barsOf = d => { const b = d.bars || {}; return { side: b.side === 'right' ? 'right' : 'left', res: b.res === 'bottom' ? 'bottom' : 'top', time: b.time === 'top' ? 'top' : 'bottom' }; };
  const flip = a => a < 0 ? a : a % 3 === 1 ? a : a % 3 ? a - 2 : a + 2, zero = v => v || 0;
  /* How much the bars take at the top and the bottom. Next to the resources the time is slimmer (t), so that large windows fit with the UI scale at 120%. */
  const heights = d => { const { res, time } = barsOf(d), t = res === time ? SLIM : TIME; return { t, top: (res === 'top' ? RES : 0) + (time === 'top' ? t : 0), low: (res === 'bottom' ? RES : 0) + (time === 'bottom' ? t : 0) }; };
  /* { window: { part: { FloatAnchor, OffsetX, OffsetY } } }, only for what moves. */
  function places(d) {
    const { side, res, time } = barsOf(d), out = {}, right = side === 'right', { top, low, t } = heights(d);
    if (!right && res === 'top' && time === 'bottom') return out;
    const put = (w, n, o) => { (out[w] = out[w] || {})[n] = { ...out[w][n], ...o }; };
    for (const [w, n, a, x, y, inside] of HUD) {
      const to = { FloatAnchor: right ? flip(a) : a, OffsetX: right ? zero(-x) : x, OffsetY: inside ? y : a > 5 ? Math.min(-8, y + TIME - low) : Math.max(8, y + top - RES) };
      if (!inside && y === -TIME) to.OffsetY = zero(-low); if (!inside && y === RES) to.OffsetY = top; if (to.FloatAnchor !== a || to.OffsetX !== x || to.OffsetY !== y) put(w, n, to);
    }
    if (right) { put('NavigationBar', 'bottombar_', { BorderLeft: 1, BorderRight: 0, PadLeft: 1, PadRight: 0 }); put('ShortcutStrip', 'left_side_bar', { BorderLeft: 1, BorderRight: 0, PadLeft: 1, PadRight: 0 }); put('Outliner', 'main_sidebar_right', { BorderLeft: 0, BorderRight: 1, PadLeft: 0, PadRight: 1 }); }
    // The resources are always at the very edge, and the time next to them when both are on the same side.
    if (res === 'bottom') { put('ResourceBar', 'topbar_resources', { FloatAnchor: 6, OffsetX: 0, OffsetY: 0, BorderTop: 1, BorderBottom: 0, PadTop: 1, PadBottom: 0 }); put('TacticalOrders', 'player_orders_bar', { FloatAnchor: 6, OffsetX: 0, OffsetY: 32 - RES }); }
    if (time === 'top') { put('SpeedControls', 'speed_cntrl', { FloatAnchor: 0, OffsetX: 0, OffsetY: res === 'top' ? RES : 0, BorderTop: 0, BorderBottom: 1, PadTop: 0, PadBottom: 1 }); put('SpeedControls', 'hud_system_banner', { FloatAnchor: 0, OffsetX: 0, OffsetY: 47 }); }
    if (t !== TIME) put('SpeedControls', 'speed_cntrl', { HeightValue: t });
    if (time === 'bottom' && res === 'bottom') put('SpeedControls', 'speed_cntrl', { FloatAnchor: 6, OffsetX: 0, OffsetY: -RES });
    // Both bars on one side leave too little room there, so large windows make room for them, and for the menu.
    for (const [w, n] of LARGE) { const o = { [right ? 'PadRight' : 'PadLeft']: BESIDE, ...(top > RES ? { PadTop: FREE } : {}), ...(low > RES ? { PadBottom: FREE } : {}) }; put(w, n, o); }
    // The list of the menu button and its message open away from the edge.
    if (res === 'bottom') { put('TacticalOrders', 'orders_dropdown', { FloatAnchor: 8, OffsetX: 0, OffsetY: -32 - (time === 'bottom' ? t : 0) }); put('TacticalOrders', 'orders_status', { FloatAnchor: 7, OffsetX: 0, OffsetY: -78 - (time === 'bottom' ? t : 0) }); } else if (time === 'top') { put('TacticalOrders', 'orders_dropdown', { OffsetY: top }); put('TacticalOrders', 'orders_status', { OffsetY: 140 }); }
    return out;
  }
  /* The arrow that folds the lists points to the edge they are at. The game only has one to the right, so this is one of our own to the left. */
  const ARROW = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADgAAAA4CAYAAACohjseAAAB1klEQVR42u3aPUrEQBTA8f9kd1X0Bl7DylNoJVp4CTvv4BbeQVhLQbBUKyvPIHgBS4v9eha+wDAguvgm8xJmYMlAwia/nUz2vXkJIsKQW8PAWwVWYAVWYAVWoHNgA4xyffnYAW6t/QDIUEYwRLgD4DDChb4Dg96Sa+AKeAVegBtgYg1ERLr8BBEZa38q320pIgvtH+u+kdU5mwIjtwSmwAWwSObhjvltWnDkFsn2SUT2RKTR403O7Qm3Gx1PX4Cb4hrraxg0LifQBS4X0A0uB9AVzhroDmcJdImzAoYotHKFswK6xVkAW9ylYua6Xen2uSRORAj/WLpvg+R94E1TnTiwfgBOgM8koO7dksUE2Eqy8gB8KG6UI1PvArjWi38HrvW7llEyew7cAisFhyJCgydoo3NxlszD9iEzi+Zg6NtDpkW2F54i56WRln/0jUekdajmDpkj2HaFzJUuuUHmTHhdIHMvWRRHdrHoVBTZ1bLhX5Ghb8uGmyIn1llH13WJ35DmtYku64MSBfhn2j/V+kS22kTXBdAUKRH2EbjXfSuzik+hd9Xiau4RsA3cAXPrSm8p4E8la/MydskavUSl7KC3pfmvXXIE63syFViBFViBFViBmdsXNsowtW5d6zYAAAAASUVORK5CYII=';
  return { ARROW, START, HUD, LARGE, heights, colors, contrast, darkEnough, make, set, barsOf, places };
})();

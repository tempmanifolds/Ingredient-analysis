// 新增名称时应先核对配方用途或出版机构，避免把分类当成配方功能。
export const functions = new Set([
  '保湿剂', '成膜剂', '皮肤调理剂', '柔润剂', '提亮成分', '抗氧化剂', '角质调理剂', '芳香剂',
  '皮肤保护剂', '紫外线吸收剂', '配方光稳定剂', '无机紫外线防晒剂', '药物成分（普通化妆品禁用）',
  '防腐剂', '溶剂', '肤感调节剂', 'pH 调节剂', '螯合剂', '蛋白水解酶', '防腐增效剂',
  '缓冲剂', '增稠剂', '乳化稳定剂', '流变调节剂', '乳化剂', '表面活性剂', '增溶剂',
  '不透明剂', '着色剂', '吸附剂', '配方抗氧化剂', '用途待核实', '抑菌成分', '稳定剂',
  '清洁剂', '稳泡剂', '增泡剂', '头发调理剂', '抗静电剂', '去屑活性成分', '药用去屑成分', '珠光剂',
  '紫外线吸收剂（UVB 为主）', '紫外线吸收剂（UVA/UVB）', '紫外线吸收剂（UVA 为主）',
  '紫外线吸收剂（长波 UVA）', '紫外线吸收剂（广谱 UVA/UVB）', '紫外线吸收剂（UVB）',
  '润湿分散剂', '配方基质', '中和剂', '乳化剂前体', '粉体包覆剂', '遮光剂', '吸油剂', '分散剂', '舒缓成分',
]);

export const publishers = new Set([
  '国家药品监督管理局', '国家药品监督管理局（北京市药监局转载）', 'SCCNFP', 'SCCS',
  'U.S. Food and Drug Administration', 'EUR-Lex', 'American College of Obstetricians and Gynecologists',
  'New York State Department of Environmental Conservation', 'PubMed', 'Cosmetic Ingredient Review',
  'European Commission', 'European Commission CosIng', 'Expert Panel for Cosmetic Ingredient Safety',
  'International Journal of Cosmetic Science', 'Dow', 'Journal of Society of Cosmetic Chemists of Japan',
  'RIFM / Food and Chemical Toxicology', 'Life Sciences', 'Pediatric Dermatology', 'dsm-firmenich',
  'Journal of Cosmetic Dermatology', '中国科学报（中国科学院转载）', 'WIPO / PCT 申请人',
  'Journal of Agricultural and Food Chemistry', 'International Journal of Molecular Sciences', 'IFRA',
  'American Academy of Dermatology', 'European Medicines Agency', 'MotherToBaby', 'NHS 111 Wales',
  'MedlinePlus', 'NCCIH', 'IARC', 'OEHHA', 'Journal of Applied Pharmaceutical Science',
]);

export const backgroundIds = new Set(['EU-COSING-FUNCTIONS', 'EU-INGREDIENT-GLOSSARY-2025']);

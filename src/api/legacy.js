// 옛 구글 시트 자료 옮기기 (관리자)
import { rpc } from './base.js';

/** dry: 똑같이 옮겨 본 뒤 모두 되돌림. 종류별로 새로 옮긴 줄 수를 돌려줌 */
export const importLegacy = (data, dry) => rpc('import_legacy', { p_data: data, p_dry: dry });
/** 보낸 자료와 저장된 자료를 비교: [종류, 옛 ID, 상태] 목록 */
export const checkLegacy = (data) => rpc('legacy_check', { p_data: data });

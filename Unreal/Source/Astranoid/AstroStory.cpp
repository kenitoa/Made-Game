#include "AstroStory.h"

#include "AstroBase.h"
#include "AstroSession.h"

namespace AstroStory
{
namespace
{
struct FChapter
{
    const TCHAR* Title;
    const TCHAR* Brief;
    const TCHAR* Memory;
};

constexpr FChapter Chapters[] = {
    { TEXT("첫 출근"),
      TEXT("서린이 그려 준 약도를 무릎에 펴고 언덕 아래를 내려다봤다. 흰 지붕도, 에어록도 보인다. 둘 사이에 서린이 노란 펜으로 그어 놓은 길만 어둡다."),
      TEXT("마지막 문을 지나 뒤를 돌아봤다. 서린이 약도에 그어 둔 노란 선이 그대로 언덕까지 이어져 있었다.") },
    { TEXT("내 몫의 공구"),
      TEXT("에어록 바깥문이 열리자마자 가람에게서 무전이 왔다. 서쪽 보급품 상자에 내 몫의 공구도 챙겨 뒀단다. 아직 계약서에 이름도 안 썼는데."),
      TEXT("측량탑에 불이 들어오자 가람이 공작대에 묻은 내 손자국을 가리켰다. 둘 다 장갑이 새까맸다.") },
    { TEXT("같은 시각에 찍었다고?"),
      TEXT("다온이 능선 사진 두 장을 보내 왔다. 집전판 한쪽은 눈이 부실 만큼 하얀데 반대편은 그림자가 길게 졌다. 둘 다 같은 시각에 찍었다고 한다."),
      TEXT("처음 잰 빛은 여덟, 필터를 지난 빛은 여섯. 공작대에 고도 기록을 옮기고 나니 어느 쪽이 다온이 찍은 자리인지 알겠다.") },
    { TEXT("빈 운전석"),
      TEXT("격납구 앞 먼지 위로 바퀴 자국이 두 줄 길게 끌려 있다. 누가 그렇게 급히 브레이크를 밟았을까. 단비가 봤을 땐 운전석이 비어 있었다는데."),
      TEXT("로버가 스스로 멈췄다. 구동 코일을 챙기기 전에 수첩에 써 둔 ‘운전자’ 세 글자를 지웠다.") },
    { TEXT("정지 14초 전"),
      TEXT("집전기와 화물 서버의 기록을 나란히 놓고 시각에 밑줄을 그었다. 마지막 한 줄은 비워 뒀다. 분화구에서 소명의 무전이 끊긴 시각을 적을 자리다."),
      TEXT("단비가 차단기를 내리기 11초 전에 집전기에서 이미 경보가 울렸다. 지구에서 답이 오자마자 단비부터 찾았다.") },
    { TEXT("침대는 창가에"),
      TEXT("승무원실 도면에 침대를 그려 넣었다가 창가 쪽으로 옮겨 그렸다. 여기까지 불을 켜려면 집광기 출력을 10kW로 올려야 한다."),
      TEXT("승무원실 문 앞에 내 것 말고도 신발이 한 켤레 더 놓여 있다. 방에 들어서며 처음으로 “다녀왔어” 하고 말했다.") },
    { TEXT("교대선이 온다"),
      TEXT("공작대에 코일과 필터, 송신부를 꺼내 놓았다. 다 모아 봐야 내 두 손에 쏙 들어간다. 이걸로 만든 등대가 저 위 교대선에서도 보일까."),
      TEXT("“창밖으로 등대가 보여요.” 교대선에서 온 첫 무전을 받아 적었다. 그다음 말은 외웠다. “이제 집에 왔네요.”") },
};

struct FTask
{
    const TCHAR* Flag;
    const TCHAR* Label;
};

struct FContract
{
    const TCHAR* Title;
    const TCHAR* Contact;
    const TCHAR* Name;
    const TCHAR* Letter;
    const TCHAR* Reply;
    const TCHAR* Reward;
    FTask Steps[4];
};

// Order is part of the save format. Each position is one bit in "grants".
constexpr FContract Contracts[] = {
    { TEXT("온실 불은 껐는데"), TEXT("H-garam"), TEXT("가람"),
      TEXT("어젯밤에 온실 불을 다 껐거든요. 그런데 맨 아래 잎 두 장이 계속 빛나더라고요. 관측 돔에 가시면 재배조 밑으로 물이 어디서 들어오는지 좀 봐 주실래요?"),
      TEXT("아이고, 이 가느다란 뿌리가 예비 배관까지 갔네요. 이쪽 밸브는 밤에도 열어 둬야겠어요."),
      TEXT("합금재 2 · 회로 1 · 섬유 1 · 100크레딧"),
      { { TEXT("H05"), TEXT("예비 배전반 복구하기") },
        { TEXT("q-H1"), TEXT("Q · 급수관 추적") },
        { TEXT("H-base35"), TEXT("돔 안 수경 재배조 분석") } } },
    { TEXT("한 줄만 거꾸로예요"), TEXT("S01"), TEXT("다온"),
      TEXT("여긴 다온. 능선 끝에 딱 한 줄만 해를 등지고 있어요. 추적기를 맞추고 금빛 문을 따라 한 번 달려 주시면 제가 여기서 패널 각도를 비교해 볼게요."),
      TEXT("찾았다, 맨 끝 지지대예요. 한 칸만 올리면 되겠어요. 거기서 잠깐만 기다려 봐요. 한꺼번에 펼쳐질 때가 제일 멋있거든요."),
      TEXT("합금재 2 · 회로 1 · 섬유 2 · 100크레딧"),
      { { TEXT("S05"), TEXT("패널 추적기 정렬하기") },
        { TEXT("q-S2"), TEXT("Q · 패널 경사 측정") },
        { TEXT("dash-S"), TEXT("Q · 서쪽 능선길 출발") } } },
    { TEXT("로버 보셨어요?"), TEXT("R01"), TEXT("단비"),
      TEXT("한 바퀴만 돌고 오랬더니 로버가 아직도 안 와요. 시험로에 유도선이 끊긴 데가 있나 봐요. 분기기까지 가서 돌아오는 쪽 회로를 열어 주실래요?"),
      TEXT("왔어요! 방금 제 창문 밑을 지나갔어요. 적재함에 실려 있던 합금재는 작업장으로 보낼게요."),
      TEXT("합금재 3 · 회로 2 · 섬유 0 · 100크레딧"),
      { { TEXT("q-R1"), TEXT("Q · 끊어진 유도선") },
        { TEXT("dash-R"), TEXT("Q · 로버 시험로 출발") },
        { TEXT("R04"), TEXT("화물 분기기 전환하기") } } },
    { TEXT("두 번째 ‘잘 자’"), TEXT("O01"), TEXT("소명"),
      TEXT("친구한테 “잘 자” 했더니 한 박자 늦게 “잘 자” 하는 거예요. 친구는 벌써 무전기를 껐다는데. 두 수신점에서 소리가 어느 쪽으로 들어오는지 들어 봐 줄래요?"),
      TEXT("분지 외벽에 부딪혀 돌아온 제 목소리였군요. 다음엔 저 벽을 향해 말을 걸어 봐야겠어요. 분지 안쪽까지 들릴지도 몰라요."),
      TEXT("합금재 1 · 회로 2 · 섬유 2 · 100크레딧"),
      { { TEXT("q-O1"), TEXT("Q · 첫 번째 반향") },
        { TEXT("q-O2"), TEXT("Q · 두 번째 반향") },
        { TEXT("O04"), TEXT("음영분지 관찰 기록하기") } } },
    { TEXT("창가 쪽은 안 추워?"), TEXT("H01"), TEXT("서린"),
      TEXT("다음 교대조에 처음 오는 친구가 있대. 첫날 저녁엔 창가에 앉혀 주고 싶은데 거기 아직 추우려나? 미도네 급수기 손보러 가는 길에 온도 좀 재 줘."),
      TEXT("21도면 딱 좋다. 잎사귀 사이로 우리가 걸어온 길이 다 보이네. 네 자리도 옆에 하나 맡아 둘게."),
      TEXT("합금재 2 · 회로 0 · 섬유 3 · 100크레딧"),
      { { TEXT("SQ-H2"), TEXT("미도의 급수기 연결") },
        { TEXT("q-H2"), TEXT("Q · 온실 온도 기록") },
        { TEXT("H06"), TEXT("관측창에서 기록 남기기") } } },
    { TEXT("또 한쪽으로 쏠려요"), TEXT("R01"), TEXT("단비"),
      TEXT("날개를 세 번이나 고쳤는데 능선에만 가면 또 한쪽으로 쏠려요. 격납고 정비대에 제 날개를 뒀어요. 모래가 잰 바람도 그쪽으로 부는지 궁금해요."),
      TEXT("어쩐지, 그 자리만 지나면 멀쩡하더라니. 다음엔 능선에서 올라오는 바람에 날개를 맡겨 볼래요. 추진력도 좀 아끼고요."),
      TEXT("합금재 1 · 회로 2 · 섬유 1 · 100크레딧"),
      { { TEXT("R-base41"), TEXT("격납고 안 정비대 사용") },
        { TEXT("q-R2"), TEXT("Q · 날개 풍압 측정") },
        { TEXT("SQ-S1"), TEXT("모래에게 측량 자료 전송") },
        { TEXT("S06"), TEXT("능선 전망대 관찰 기록") } } },
};

struct FCourse
{
    const TCHAR* Id;
    const TCHAR* Title;
    int32 Gates;
};

constexpr FCourse Courses[] = {
    { TEXT("dash-H"), TEXT("에어록 내리막"), 4 },
    { TEXT("dash-S"), TEXT("서쪽 능선길"), 5 },
    { TEXT("dash-R"), TEXT("로버 시험로"), 5 },
    { TEXT("dash-O"), TEXT("분화구 오르막"), 5 },
};

constexpr int32 JobCount = UE_ARRAY_COUNT(Contracts);
constexpr int32 CourseCount = UE_ARRAY_COUNT(Courses);

struct FView
{
    const TCHAR* Id;
    const TCHAR* Power;
    const TCHAR* Before;
    const TCHAR* After;
};

constexpr FView Views[] = {
    { TEXT("H06"), TEXT("H05"), TEXT("생태 돔의 잎 너머로 능선이 길게 뻗어 있다."), TEXT("주황색 유도등이 차례로 켜진다. 기지의 둥근 윤곽이 어둠 속에서 이어진다.") },
    { TEXT("S06"), TEXT("S05"), TEXT("빛을 등진 집전판이 바닥에 길고 날카로운 그림자를 드리운다."), TEXT("패널들이 햇빛을 향해 고개를 돌린다. 가장자리에서 가느다란 빛이 번진다.") },
    { TEXT("R06"), TEXT("R03"), TEXT("로버의 바퀴에 회색 먼지가 반쯤 굳어 있다. 출고 기록은 14초 전에서 멈췄다."), TEXT("로버가 깨어나자 유리 너머로 정비 램프가 반짝인다. 다음 교대조의 출발 준비가 끝났다.") },
    { TEXT("O04"), TEXT("O03"), TEXT("분화구 안쪽은 한낮에도 검다. 달의 이쪽에서는 지구를 직접 볼 수 없다."), TEXT("안테나가 포착한 궤적이 분화구 너머로 이어진다. 이 길을 따라 우리의 목소리가 지구로 간다.") },
};

FString Label(const FAstroSession& S, const FString& Id)
{
    const FAstroPoint* Point = S.Find(Id);
    return Point ? Point->Label : Id;
}

void Complete(FAstroSession& S, const FString& Flag, const FString& Result)
{
    S.Mark(Flag);
    if (S.Save()) S.Notify(Result);
}

bool HasBackup(const FAstroSession& S)
{
    return S.Has(TEXT("R05")) || S.Has(TEXT("O02"));
}

bool Claimed(const FAstroSession& S, int32 Index)
{
    return (S.Count(TEXT("grants")) & (1 << Index)) != 0;
}

int32 CourseIndex(const FString& Id)
{
    for (int32 Index = 0; Index < CourseCount; ++Index)
    {
        if (Id == Courses[Index].Id) return Index;
    }
    return INDEX_NONE;
}

struct FGoal
{
    FString Id;
    FString Label;
    int32 Chapter = 0;
    bool bCommission = false;
};

FGoal BuildingGoal(const FAstroSession& S, int32 Chapter)
{
    const auto Goal = AstroBase::NextGoal(S);
    return { Goal.Key, Goal.Value, Chapter };
}

FGoal Campaign(const FAstroSession& S)
{
    if (!S.Has(TEXT("H01"))) return { TEXT("H01"), TEXT("서린에게 임무 받기"), 1 };
    if (!S.Has(TEXT("dash-H"))) return { TEXT("dash-H"), TEXT("Q · 에어록 내리막 발신기"), 1 };
    if (!S.Has(TEXT("H02"))) return { TEXT("H02"), TEXT("에어록 훈련 마치기"), 1 };
    if (!S.Has(TEXT("accepted"))) return { TEXT("H-garam"), TEXT("가람과 건설 계약하기"), 2 };
    if (!S.Has(TEXT("b01"))) return BuildingGoal(S, 2);
    if (!S.Has(TEXT("pinned"))) return BuildingGoal(S, 3);
    if (!S.Has(TEXT("q-S0"))) return { TEXT("q-S0"), TEXT("Q · 일사량 판독"), 3 };
    if (!S.Has(TEXT("q-S1"))) return { TEXT("q-S1"), TEXT("Q · 반사광 비교"), 3 };
    if (!S.Has(TEXT("S02"))) return { TEXT("S02"), TEXT("집전기 기록 복구하기"), 3 };
    if (!S.Has(TEXT("b02"))) return BuildingGoal(S, 3);
    if (!S.Has(TEXT("q-R0"))) return { TEXT("q-R0"), TEXT("Q · 로버 제동 흔적"), 4 };
    if (!S.Has(TEXT("R03"))) return { TEXT("R03"), TEXT("화물 배전반 복구하기"), 4 };
    if (!HasBackup(S)) return { TEXT("R05"), TEXT("로버 백업 열기"), 4 };
    if (!S.Has(TEXT("found-R"))) return { TEXT("B-rail"), TEXT("이송 기록 회수하기"), 4 };
    if (!S.Has(TEXT("q-O0"))) return { TEXT("q-O0"), TEXT("Q · 반송파 분리"), 5 };
    if (!S.Has(TEXT("dash-O"))) return { TEXT("dash-O"), TEXT("Q · 분화구 오르막 발신기"), 5 };
    if (!S.Has(TEXT("O03"))) return { TEXT("O03"), TEXT("중계 안테나 정렬하기"), 5 };
    if (!S.Has(TEXT("found-O"))) return { TEXT("B-wave"), TEXT("수신 기록 회수하기"), 5 };
    if (!S.Has(TEXT("H03"))) return { TEXT("H03"), TEXT("정지 원인 대조하기"), 5 };
    if (!S.Has(TEXT("O06"))) return { TEXT("O06"), TEXT("지구에 보고서 보내기"), 5 };
    if (!S.Has(TEXT("b03")) || !S.Has(TEXT("b04"))) return BuildingGoal(S, 6);
    if (S.Has(TEXT("commissioned"))) return { TEXT(""), TEXT("기지 완공 · 자유 탐사"), 0 };
    if (!S.Has(TEXT("q-H0"))) return { TEXT("q-H0"), TEXT("Q · 착륙 기준점 측정"), 7 };
    if (!AstroBase::Active(S, TEXT("solar"))) return { TEXT("B-terminal"), TEXT("집광기 가동하기"), 7 };
    if (!S.Count(TEXT("upgraded"))) return { TEXT("B-terminal"), TEXT("집광기 다시 증설하기"), 7 };
    if (!AstroBase::Active(S, TEXT("bench"))) return { TEXT("B-terminal"), TEXT("공작대 가동하기"), 7 };
    if (!AstroBase::Active(S, TEXT("tower"))) return { TEXT("B-terminal"), TEXT("측량탑 가동하기"), 7 };
    if (!AstroBase::Active(S, TEXT("cabin"))) return { TEXT("B-terminal"), TEXT("승무원실 가동하기"), 7 };
    return { TEXT("B-terminal"), TEXT("궤도 등대 조립하기"), 7, true };
}

FGoal JobGoal(const FAstroSession& S, int32 Index)
{
    const auto& Job = Contracts[Index];
    for (const auto& Step : Job.Steps)
    {
        if (!Step.Flag || S.Has(Step.Flag)) continue;
        const FString Flag = Step.Flag;
        if (Flag == TEXT("SQ-H2"))
        {
            if (!S.Has(TEXT("H04"))) return { TEXT("H04"), TEXT("온실 보급대장 확인") };
            if (!S.Has(TEXT("R02"))) return { TEXT("R02"), TEXT("보급품 라벨 확인") };
            return { TEXT("H04"), Step.Label };
        }
        if (Flag == TEXT("SQ-S1")) return { TEXT("S04"), Step.Label };
        return { Flag, Step.Label };
    }
    return { Job.Contact, FString(Job.Name) + TEXT("에게 결과 전달") };
}

// pin = 0 tracks the main story, then one-based job indices, then course retries.
FGoal Tracked(const FAstroSession& S)
{
    const int32 Index = S.Count(TEXT("pin")) - 1;
    if (Index >= 0 && Index < JobCount && S.Has(TEXT("accepted")) && !Claimed(S, Index))
        return JobGoal(S, Index);
    if (Index >= JobCount && Index < JobCount + CourseCount)
    {
        const auto& Course = Courses[Index - JobCount];
        if (S.Has(Course.Id)) return { Course.Id, FString(Course.Title) + TEXT(" 재도전 · Q") };
    }
    return Campaign(S);
}

void Track(FAstroSession& S, int32 Pin)
{
    S.Relay = {};
    S.Set(TEXT("pin"), Pin);
    if (S.Save()) S.Notify(Objective(S));
}

void JobList(FAstroSession& S);

void Letter(FAstroSession& S, int32 Index)
{
    const auto& Job = Contracts[Index];
    const bool bDone = Claimed(S, Index);
    FString Body = bDone ? Job.Reply : Job.Letter;
    Body += TEXT("\n");
    for (const auto& Step : Job.Steps)
    {
        if (!Step.Flag) continue;
        Body += S.Has(Step.Flag) ? TEXT("\n완료   ") : TEXT("\n•   ");
        Body += Step.Label;
    }
    Body += FString(TEXT("\n\n")) + Job.Reward;
    TArray<FAstroChoice> Choices;
    if (!bDone && S.Has(TEXT("accepted")))
    {
        const auto Goal = JobGoal(S, Index);
        Choices.Add({ FString(TEXT("의뢰 추적 · ")) + Goal.Label, [&S, Index]() { Track(S, Index + 1); } });
    }
    else if (!bDone)
    {
        Body += TEXT("\n에어록 훈련을 마치고 가람과 건설 계약을 맺으세요.");
    }
    Choices.Add({ TEXT("승무원의 편지"), [&S]() { JobList(S); } });
    S.Panel(FString(Job.Name) + TEXT(" · ") + Job.Title, Body, MoveTemp(Choices));
}

void JobList(FAstroSession& S)
{
    TArray<FAstroChoice> Choices;
    for (int32 Index = 0; Index < JobCount; ++Index)
    {
        const auto& Job = Contracts[Index];
        const TCHAR* Status = Claimed(S, Index) ? TEXT("완료 · ") : S.Count(TEXT("pin")) == Index + 1 ? TEXT("추적 · ") : TEXT("");
        Choices.Add({ FString(Status) + Job.Name + TEXT(" · ") + Job.Title, [&S, Index]() { Letter(S, Index); } });
    }
    Choices.Add({ TEXT("일지로 돌아가기"), [&S]() { Journal(S); } });
    S.Panel(FString::Printf(TEXT("승무원의 편지 · %d / 6"), CompletedContracts(S)),
        TEXT("의뢰 3건을 마치면 달리기에 드는 추진력이 줄어요. 6건을 마치면 탐색 반경이 10m로 늘고 재사용 시간이 0.8초로 줄어요."), MoveTemp(Choices));
}

bool Report(FAstroSession& S, const FString& Id)
{
    const int32 Index = S.Count(TEXT("pin")) - 1;
    if (Index < 0 || Index >= JobCount || !S.Has(TEXT("accepted")) || Claimed(S, Index)) return false;
    const auto& Job = Contracts[Index];
    if (Job.Contact != Id || JobGoal(S, Index).Id != Id) return false;
    S.Panel(FString(Job.Name) + TEXT(" · ") + Job.Title, Job.Reply, {
        { FString(TEXT("결과 전달 · ")) + Job.Reward, [&S, Index]()
            {
                if (!AstroBase::Grant(S, Index)) return;
                S.Set(TEXT("pin"), 0);
                if (!S.Save()) return;
                const int32 Count = CompletedContracts(S);
                S.Notify(Count == 3 ? TEXT("우주복 개선 · 달리기 소모 10 / 초")
                    : Count == 6 ? TEXT("우주복 개선 · 조사 반경 10m, Q 충전 0.8초") : TEXT("의뢰 완료 · 보상을 받았습니다."));
            } },
        { TEXT("나중에 전달"), []() {} }
    });
    return true;
}

void CourseBook(FAstroSession& S)
{
    TArray<FAstroChoice> Choices;
    if (IsRacing(S))
    {
        Choices.Add({ TEXT("현재 기록 취소"), [&S]() { S.Relay = {}; S.Notify(TEXT("출발점에서 Q로 다시 시작하세요.")); } });
    }
    FString Body = TEXT("발신기에서 Q로 출발하세요. Shift로 달려 금빛 문을 차례로 통과하세요. Q를 누르면 다음 문을 바라봅니다.\n");
    for (int32 Index = 0; Index < CourseCount; ++Index)
    {
        const auto& Course = Courses[Index];
        const int32 Best = S.Count(FString(TEXT("best:")) + Course.Id);
        Body += FString(TEXT("\n")) + Course.Title + TEXT(" · ");
        if (Best > 0) Body += FString::Printf(TEXT("%.2f초"), Best * 0.01);
        else Body += S.Has(Course.Id) ? TEXT("완주") : TEXT("기록 없음");
        if (!S.Has(Course.Id)) continue;
        Choices.Add({ FString(Course.Title) + TEXT(" 재도전"), [&S, Index]() { Track(S, JobCount + Index + 1); } });
    }
    Choices.Add({ TEXT("일지로 돌아가기"), [&S]() { Journal(S); } });
    S.Panel(TEXT("달리기 기록"), Body, MoveTemp(Choices));
}

void Incident(FAstroSession& S)
{
    FString Body;
    for (const auto* Log : { TEXT("S02"), TEXT("R03"), TEXT("O03") })
        Body += Label(S, Log) + (S.Has(Log) ? TEXT(" · 확보\n") : TEXT(" · 미확보\n"));
    Body += HasBackup(S) ? TEXT("시각 대조 자료 확보") : TEXT("로버 백업 또는 광학 자료실에서 시각을 확인하세요.");
    if (S.Has(TEXT("H03"))) Body += TEXT("\n집전기 경보가 단비의 전력 차단보다 11초 먼저 울렸다.");
    if (S.Has(TEXT("O06"))) Body += S.Has(TEXT("private")) ? TEXT("\n개인 음성은 기지에 보관했다.") : TEXT("\n지구로 원자료를 전송했다.");
    S.Panel(TEXT("사고 기록"), Body, {
        { TEXT("기지 지도"), [&S]() { S.Map(); } },
        { TEXT("일지"), [&S]() { Journal(S); } }
    });
}

void Archive(FAstroSession& S)
{
    FString Body;
    int32 Shards = 0;
    for (const auto& Point : S.Points)
        if (Point.Kind == TEXT("collectible") && S.Has(Point.Id)) ++Shards;
    Body += FString::Printf(TEXT("별빛 조각 %d / 12  ·  "), Shards);
    Body += Shards == 12 ? TEXT("무제한 활공") : TEXT("주변 조각은 Q로 회수하세요.");
    Body += S.Has(TEXT("SQ-H2")) ? TEXT("\n온실 급수기 가동 중") : TEXT("\n온실 보급대장과 격납구 상자 라벨을 대조하세요.");
    Body += S.Has(TEXT("SQ-S1")) ? TEXT("\n측량 메모 · 격납구 동쪽 분기기로 화물로를 전환할 수 있다.")
        : TEXT("\n능선의 로버 흔적과 측량 스캐너를 조사하세요.");
    if (S.Has(TEXT("S-service"))) Body += TEXT("\n모래의 수첩 · 스캐너 남서쪽에 전망대가 있다.");
    if (S.Has(TEXT("S-weather"))) Body += TEXT("\n첫 교대 일지 · 집전판이 처음 바람을 맞은 날, 세 사람이 능선에 함께 섰다.");
    TArray<FAstroChoice> Choices;
    for (const auto& View : Views)
    {
        if (!S.Has(View.Id)) continue;
        const FString Title = Label(S, View.Id);
        const auto* Line = S.Has(FString(View.Id) + TEXT("-lit")) ? View.After : View.Before;
        Choices.Add({ Title, [&S, Title, Line]()
            {
                S.Panel(Title, Line, { { TEXT("탐사 기록"), [&S]() { Archive(S); } } });
            } });
    }
    Choices.Add({ TEXT("사고 기록"), [&S]() { Incident(S); } });
    Choices.Add({ TEXT("일지"), [&S]() { Journal(S); } });
    S.Panel(TEXT("탐사 기록"), Body, MoveTemp(Choices));
}

void ChapterPage(FAstroSession& S, int32 Number)
{
    const auto Goal = Campaign(S);
    const auto& Chapter = Chapters[Number - 1];
    const bool bCurrent = Goal.Chapter == Number;
    const FString Body = bCurrent ? FString(Chapter.Brief) + TEXT("\n\n") + Goal.Label : FString(Chapter.Memory);
    TArray<FAstroChoice> Choices;
    if (bCurrent)
    {
        Choices.Add({ TEXT("메인 길 안내"), [&S, Id = Goal.Id]()
            {
                Track(S, 0);
                S.GoTo(Id);
            } });
    }
    if (Number > 1)
        Choices.Add({ TEXT("이전 장"), [&S, Number]() { ChapterPage(S, Number - 1); } });
    if (Number < (Goal.Chapter ? Goal.Chapter : 7))
        Choices.Add({ TEXT("다음 장"), [&S, Number]() { ChapterPage(S, Number + 1); } });
    Choices.Add({ TEXT("일지로 돌아가기"), [&S]() { Journal(S); } });
    S.Panel(FString::Printf(TEXT("제%d장 · %s"), Number, Chapter.Title), Body, MoveTemp(Choices));
}

void Talk(FAstroSession& S, const FString& Id, const FString& Title, const FString& Line, const FString& Extra)
{
    TArray<FAstroChoice> Choices;
    auto Accept = [&S, Id]()
    {
        if (Id == TEXT("H01") && !S.Has(Id))
            Complete(S, Id, TEXT("에어록 내리막 · 발신기 앞에서 Q를 누르세요."));
    };
    Choices.Add({ TEXT("확인"), Accept });
    Choices.Add({ TEXT("더 물어보기"), [&S, Title, Extra, Accept]()
        {
            S.Panel(Title, Extra, { { TEXT("확인"), Accept } });
        } });
    if (S.Has(TEXT("accepted")))
    {
        for (int32 Index = 0; Index < JobCount; ++Index)
        {
            if (Id != Contracts[Index].Contact || Claimed(S, Index)) continue;
            Choices.Add({ FString(TEXT("의뢰 · ")) + Contracts[Index].Title, [&S, Index]() { Letter(S, Index); } });
        }
        if (Id == TEXT("H01")) Choices.Add({ TEXT("개인 부지 이야기"), [&S]() { AstroBase::Home(S); } });
    }
    S.Panel(Title, Line, MoveTemp(Choices));
}

bool Crew(FAstroSession& S, const FString& Id)
{
    if (Id == TEXT("H01"))
    {
        const auto* Line = S.Has(TEXT("commissioned")) ? TEXT("저 불빛 보이죠? 교대선에서 우리 집이 보인대요.")
            : S.Has(TEXT("O06")) ? TEXT("지구에서 수신 확인이 왔어요. 이제 교대선이 돌아올 수 있게 데크에 궤도 등대를 세워 주세요.")
            : S.Has(TEXT("dash-H")) ? TEXT("세 장치의 시각을 맞춰 사고 원인을 찾고, 기지에 궤도 등대를 세워야 해요.")
            : TEXT("기록관님, 귀환 유도선이 끊겼어요. 길 위 발신기에서 Q를 누르고 Shift로 금빛 문을 지나세요. 가람과 기지를 지어야 교대선이 돌아올 수 있어요.");
        Talk(S, Id, TEXT("서린 · 기지 관제관"), Line,
            TEXT("일지에서 길 안내를 누르면 발신기까지 안내해요. 출발 후에는 직접 달려야 해요. 첫 코스는 정면으로 쭉 가세요. 시간제한은 없어요."));
    }
    else if (Id == TEXT("H-garam"))
    {
        if (S.Has(TEXT("H02")) && !S.Has(TEXT("accepted")))
        {
            AstroBase::Menu(S);
            return true;
        }
        const auto* Line = S.Has(TEXT("b02")) ? TEXT("이제 능선에서 길을 잃을 일은 없겠어요. 고도 기록이 선명하게 남았어요.")
            : S.Has(TEXT("b01")) ? TEXT("탑이 보이네요! 신호를 고정하고 능선의 기록을 가져와 주세요.")
            : S.Has(TEXT("accepted")) ? TEXT("작업장에 전력을 연결하려면 먼저 집광기를 펼쳐야 해요.")
            : S.Has(TEXT("SQ-H2")) ? TEXT("온실 급수기 돌아가는 소리 들려요? 다음 교대 때는 신선한 채소를 먹겠네요.")
            : TEXT("안쪽 문이 잠기면 압력을 맞추고 그다음에 바깥 문을 여세요.");
        Talk(S, Id, TEXT("가람 · 기밀 설비 기술자"), Line, S.Has(TEXT("accepted"))
            ? TEXT("측량탑 도면은 전원이 켜진 공작대에서 복원할 수 있어요. 재료는 진입대 서쪽에 두었어요.")
            : TEXT("예비 배전반에서 복도와 외벽의 불도 켤 수 있어요."));
    }
    else if (Id == TEXT("S01"))
        Talk(S, Id, TEXT("다온 · 표면 활동 책임자 · 무전"), TEXT("여긴 다온. 무전 잘 들려요? 집전기 점검실의 기록함은 외부 격벽부터 잠가야 열려요."),
            TEXT("패널 추적기를 정렬하면 멈춘 패널들이 태양 쪽으로 움직일 거예요."));
    else if (Id == TEXT("R01"))
        Talk(S, Id, TEXT("단비 · 전력 기술자"), TEXT("제가 차단기를 내리기 전에 이미 센서에서 경보가 울렸어요. 배전반을 복구하면 증거가 있을 거예요."),
            TEXT("작업 센서와 화물 서버를 우선 연결하세요. 로버 백업에도 시간이 찍혀 있을 거예요."));
    else if (Id == TEXT("O01"))
        Talk(S, Id, TEXT("소명 · 통신 책임자"), TEXT("중계 안테나를 정렬하면 끊기기 전의 신호를 되살릴 수 있어요."),
            TEXT("달 뒷면에서 지구와 통신하려면 궤도 중계기를 거쳐야 해요. 광학 자료실에서 수신 백업도 확인해 봐요."));
    else return false;
    return true;
}

void Pressure(FAstroSession& S, const FString& Id, int32 Phase = 0)
{
    const bool bTraining = Id == TEXT("H02");
    struct FInstruction
    {
        const TCHAR* Action;
        const TCHAR* State;
    };
    constexpr FInstruction Training[] = {
        { TEXT("안쪽 문 잠금"), TEXT("생태 돔의 모의 훈련을 시작합니다. 외부와 연결하기 전에 안쪽을 밀폐하세요.") },
        { TEXT("압력 맞추기"), TEXT("두 문이 잠겼습니다. 전환실 압력을 조정하세요.") },
        { TEXT("바깥쪽 문 열기"), TEXT("압력 전환 완료. 월면 쪽으로 출구를 여세요.") }
    };
    constexpr FInstruction Collector[] = {
        { TEXT("외부 격벽 잠금"), TEXT("집전기 기록함에서 외부와 연결된 격벽을 찾으세요.") },
        { TEXT("기압 일치 확인"), TEXT("계기판의 두 압력 표시를 대조하세요.") },
        { TEXT("기록함 열기"), TEXT("점검실 기압이 정상입니다. 정지 이력을 읽을 수 있습니다.") }
    };
    const auto* Steps = bTraining ? Training : Collector;
    TArray<FAstroChoice> Choices;
    for (int32 Index : { 1, 0, 2 })
    {
        if (Index < Phase) continue;
        Choices.Add({ Steps[Index].Action, [&S, Id, Index, Phase, bTraining]()
        {
            if (Index != Phase)
            {
                Pressure(S, Id, Phase);
                S.Notify(TEXT("잠금 장치 작동 · 상태 안내를 확인하세요."));
            }
            else if (Phase < 2) Pressure(S, Id, Phase + 1);
            else if (!bTraining) Complete(S, Id, TEXT("집전기 기록 확보 · 정지 14초 전 첫 경보"));
            else
            {
                S.Mark(Id);
                S.Save();
                S.Panel(TEXT("에어록 훈련 완료"), TEXT("가람 · “중앙 데크를 펼치면 조난 신호를 받을 수 있어요. 첫 작업장을 함께 지어 봐요.”"), {
                    { TEXT("가람의 건설 계약"), [&S]() { AstroBase::Menu(S); } },
                    { TEXT("걸어서 탐사하기"), []() {} },
                    { TEXT("태양광 능선으로 전송"), [&S]() { S.Travel(TEXT("S")); } }
                });
            }
        } });
    }
    S.Panel(Label(S, Id), FString::Printf(TEXT("%d / 3   %s"), Phase + 1, Steps[Phase].State), MoveTemp(Choices));
}

void Power(FAstroSession& S, const FString& Id, int32 Selected = 0)
{
    const bool bCargo = Id == TEXT("R03");
    const TCHAR* Names[] = { bCargo ? TEXT("로버 충전") : TEXT("복도 유도등"), bCargo ? TEXT("작업 센서") : TEXT("온실 조명"),
        bCargo ? TEXT("화물 서버") : TEXT("외벽 안내등") };
    const int32 Costs[] = { bCargo ? 5 : 2, bCargo ? 2 : 5, 4 };
    int32 Used = 0;
    TArray<FAstroChoice> Choices;
    for (int32 I = 0; I < 3; ++I)
    {
        const int32 Bit = 1 << I;
        if (Selected & Bit) Used += Costs[I];
        Choices.Add({ FString::Printf(TEXT("[%s]  %s · %d kW"), Selected & Bit ? TEXT("연결") : TEXT("꺼짐"), Names[I], Costs[I]),
            [&S, Id, Selected, Bit]() { Power(S, Id, Selected ^ Bit); } });
    }
    Choices.Add({ TEXT("전력 연결"), [&S, Id, Selected, Used, bCargo]()
    {
        if (Used == 6) Complete(S, Id, bCargo ? TEXT("화물 서버 복구 · 로버 정지 기록 확보") : TEXT("거주 링 외벽 안내등 점등"));
        else
        {
            Power(S, Id, Selected);
            S.Notify(Used > 6 ? TEXT("용량 초과 · 연결한 회로를 줄이세요.") : TEXT("우선 설비 두 곳을 선택하세요."));
        }
    } });
    const auto* Essential = bCargo ? TEXT("작업 센서와 화물 서버") : TEXT("복도 유도등과 외벽 안내등");
    S.Panel(Label(S, Id), FString::Printf(TEXT("%s에 전원을 공급하세요.\n%d / 6 kW"), Essential, Used), MoveTemp(Choices));
}

void Align(FAstroSession& S, const FString& Id, int32 A = 0, int32 B = 0)
{
    const bool bAntenna = Id == TEXT("O03");
    const int32 First = bAntenna ? 3 : 1;
    const int32 Second = bAntenna ? 1 : 2;
    S.Panel(Label(S, Id), FString::Printf(TEXT("기준값 %d · %d 에 맞추세요. 누를 때마다 0부터 3까지 순환합니다."), First, Second), {
        { FString::Printf(TEXT("%s · %d"), bAntenna ? TEXT("방위") : TEXT("집전판 각도"), A), [&S, Id, A, B]() { Align(S, Id, (A + 1) % 4, B); } },
        { FString::Printf(TEXT("%s · %d"), bAntenna ? TEXT("수신 대역") : TEXT("센서 기준점"), B), [&S, Id, A, B]() { Align(S, Id, A, (B + 1) % 4); } },
        { TEXT("정렬 적용"), [&S, Id, A, B, First, Second, bAntenna]()
            {
                if (A == First && B == Second)
                    Complete(S, Id, bAntenna ? TEXT("중계 안테나 연결 · 수신 기록 확보") : TEXT("패널 추적 재개 · 능선 관측 기록 갱신"));
                else
                {
                    Align(S, Id, A, B);
                    S.Notify(A != First ? TEXT("첫 번째 값이 기준과 다릅니다.") : TEXT("두 번째 값이 기준과 다릅니다."));
                }
            } }
    });
}

void Ending(FAstroSession& S)
{
    if (!S.Has(TEXT("H03")))
    {
        S.Notify(TEXT("거주 링 통합 기록실에서 사건을 먼저 확인하세요."));
        return;
    }
    auto Confirm = [&S](bool bFull)
    {
        S.Panel(bFull ? TEXT("원자료 포함 전송") : TEXT("개인 기록 제외 전송"),
            bFull ? TEXT("승무원 음성까지 포함한 전체 자료를 지구로 보냅니다. 한 번만 확정할 수 있습니다.")
            : TEXT("개인 음성을 제외한 장비 기록과 사고 보고서를 지구로 보냅니다. 한 번만 확정할 수 있습니다."), {
            { TEXT("전송 확정"), [&S, bFull]()
                {
                    if (S.Has(TEXT("O06"))) return;
                    S.Mark(bFull ? TEXT("full") : TEXT("private"));
                    S.Mark(TEXT("O06"));
                    S.Save();
                    FString Result = TEXT("집전기 이상을 알리는 첫 신호가 지구에 도착했습니다. 단비의 조작이 원인이 아니었다는 사실도 함께요.\n");
                    Result += bFull ? TEXT("지상 관제팀은 승무원의 목소리로 당시 상황을 재구성합니다.") : TEXT("가족에게 남긴 승무원들의 말은 기지에 보관됩니다.");
                    S.Panel(TEXT("중계 완료"), Result, {
                        { TEXT("기지 완공 준비 확인"), [&S]() { Journal(S); } },
                        { TEXT("탐사 계속하기"), []() {} }
                    });
                } },
            { TEXT("다시 선택"), [&S]() { Ending(S); } }
        });
    };
    S.Panel(TEXT("지구로 보내는 기록"), TEXT("정지 직전 14초의 기록을 복원했습니다. 어떤 자료를 전송할까요?"), {
        { TEXT("원자료까지 모두 보내기"), [Confirm]() { Confirm(true); } },
        { TEXT("개인 기록 제외하기"), [Confirm]() { Confirm(false); } }
    });
}

void Assemble(FAstroSession& S, int32 Stage)
{
    constexpr const TCHAR* Parts[] = { TEXT("구동 코일"), TEXT("광학 필터"), TEXT("송신부") };
    TArray<FAstroChoice> Choices;
    FString Body = TEXT("회전축을 돌리고 빛을 거른 다음 교대선으로 신호를 쏘세요.\n");
    for (int32 I = 0; I < Stage; ++I)
    {
        if (I > 0) Body += TEXT(" → ");
        Body += Parts[I];
    }
    for (int32 I = 2; I >= Stage; --I)
    {
        Choices.Add({ FString(Parts[I]) + TEXT(" 결합"), [&S, I, Stage]()
            {
                if (I == Stage) Assemble(S, Stage + 1);
                else
                {
                    Assemble(S, Stage);
                    S.Notify(Stage == 0 ? TEXT("회전축을 움직일 부품을 먼저 결합하세요.") : TEXT("빛을 거를 부품을 먼저 결합하세요."));
                }
            } });
    }
    if (Stage == 3)
    {
        Choices.Add({ TEXT("등대 건설 · 교대선 유도"), [&S]()
            {
                if (!Tracked(S).bCommission) return;
                S.Mark(TEXT("commissioned"));
                S.Save();
                FString Result = TEXT("“여기는 교대선. 창밖으로 등대가 보여요. 이제 집에 왔네요.”\n첫 교대조 · ");
                Result += S.Has(TEXT("joined-danbi")) ? TEXT("단비") : TEXT("다온");
                Result += S.Has(TEXT("private")) ? TEXT("\n장비 기록으로 사고를 확인했습니다. 개인 음성은 기지에 남았습니다.") : TEXT("\n교대조는 전송된 음성을 들으며 착륙합니다.");
                S.Panel(TEXT("기지 완공 · 교대선이 온다"), Result, {
                    { TEXT("탐사 계속하기"), []() {} },
                    { TEXT("현장 의뢰 보기"), [&S]() { JobList(S); } }
                });
            } });
    }
    Choices.Add({ TEXT("기지 설비 관리"), [&S]() { AstroBase::Interact(S, TEXT("B-terminal")); } });
    S.Panel(TEXT("궤도 등대 조립"), Body, MoveTemp(Choices));
}

void Observe(FAstroSession& S, const FView& View)
{
    const bool bLit = S.Has(View.Power);
    const FString Id = View.Id;
    auto Record = [&S, Id, bLit](bool bReward)
    {
        if (bReward) S.Mark(TEXT("S-weather"));
        if (bLit) S.Mark(Id + TEXT("-lit"));
        Complete(S, Id, bReward ? TEXT("교대 일지 확보 · 탐사 기록에 추가했습니다.") : TEXT("일지에 관찰 기록을 남겼습니다."));
    };
    TArray<FAstroChoice> Choices;
    if (Id == TEXT("S06") && S.Has(TEXT("b02")) && !S.Has(TEXT("S-weather")))
        Choices.Add({ TEXT("보상함 열기 · 교대 일지"), [Record]() { Record(true); } });
    Choices.Add({ TEXT("관찰 기록 남기기"), [Record]() { Record(false); } });
    S.Panel(Label(S, Id), bLit ? View.After : View.Before, MoveTemp(Choices));
}

void Greenhouse(FAstroSession& S)
{
    if (S.Has(TEXT("SQ-H2")))
    {
        S.Notify(TEXT("미도 · 물방울이 맺혔어요. 제일 먼저 자란 잎은 기록관님 몫이에요."));
        return;
    }
    const bool bReady = S.Has(TEXT("H04")) && S.Has(TEXT("R02"));
    S.Panel(TEXT("미도 · 급수기 부품 왔나요?"), bReady
        ? TEXT("모듈 번호 H-04가 일치해요. 급수기에 부품을 끼우고 시험 운전해 볼까요?")
        : TEXT("급수기 부품을 기다리고 있어요. 보급대장에 H-04라고 적혀 있는데, 격납구 상자의 라벨을 확인해 주실래요?"), {
        { bReady ? TEXT("온실 급수기 연결") : TEXT("보급대장 확인"), [&S, bReady]()
            {
                if (bReady) Complete(S, TEXT("SQ-H2"), TEXT("의뢰 완료 · 온실 급수기가 가동됩니다."));
                else Complete(S, TEXT("H04"), S.Has(TEXT("R02")) ? TEXT("라벨 일치 · 보급 상자를 다시 확인하세요.") : TEXT("의뢰 등록 · 격납구에서 보급품 라벨 찾기"));
            } }
    });
}

void Survey(FAstroSession& S, bool bSkipNote = false)
{
    if (!bSkipNote && S.Has(TEXT("b02")) && !S.Has(TEXT("S-service")))
    {
        S.Panel(TEXT("모래의 정비 수첩"), TEXT("“팬이 멈추면 여기서 남서쪽으로 걸어가. 집전판 그늘 끝에서 능선 전망대가 보여.”"), {
            { TEXT("수첩 기록하기"), [&S]() { Complete(S, TEXT("S-service"), TEXT("외곽 정비로 기록 · 전망대 보상함으로 이어집니다.")); } },
            { TEXT("측량 스캐너 사용"), [&S]() { Survey(S, true); } }
        });
        return;
    }
    if (S.Has(TEXT("SQ-S1")))
    {
        S.Notify(TEXT("모래 · 로버 주행 경로를 기지 지도에 정리해 뒀어요."));
        return;
    }
    const bool bReady = S.Has(TEXT("S03")) || S.Has(TEXT("S04"));
    S.Panel(TEXT("모래 · 로버가 지나간 길"), bReady
        ? TEXT("이 궤적이라면 마지막 운행 경로를 복원할 수 있겠어요. 제 단말로 보내 주세요.")
        : TEXT("로버가 마지막으로 어디를 지나갔는지 알아야 해요. 월면의 바퀴 자국을 조사하거나 여기서 지형을 스캔해 주세요."), {
        { bReady ? TEXT("측량 자료 전송") : TEXT("지형 스캔"), [&S, bReady]()
            {
                if (bReady) Complete(S, TEXT("SQ-S1"), TEXT("의뢰 완료 · 측량 메모를 추가했습니다."));
                else
                {
                    S.Mark(TEXT("S04"));
                    S.Save();
                    Survey(S, true);
                }
            } }
    });
}

bool ReadLog(FAstroSession& S, const FString& Id)
{
    struct FLog
    {
        const TCHAR* Id;
        const TCHAR* Description;
        const TCHAR* Action;
    };
    constexpr FLog Logs[] = {
        { TEXT("R02"), TEXT("모듈 번호 H-04. 사라진 온실 보급품이다."), TEXT("보급품 라벨 등록") },
        { TEXT("S03"), TEXT("바퀴 자국이 능선을 따라 길게 휘어져 있다. 로버는 점검실 앞에서 멈췄다."), TEXT("월면 흔적 등록") },
        { TEXT("R04"), TEXT("화물로를 우회선으로 돌리면 거주 링으로 통하는 정비문이 열립니다."), TEXT("화물로 전환") },
        { TEXT("R05"), TEXT("로버 비상 전원에 장비 경보와 단비의 조작 시각이 보존되어 있다."), TEXT("로버 백업 확보") },
        { TEXT("O02"), TEXT("중계기에서 받은 마지막 영상에 집전기 경보 시각이 보인다."), TEXT("수신 백업 확보") }
    };
    for (const auto& Log : Logs)
    {
        if (Id != Log.Id) continue;
        S.Panel(Label(S, Id), Log.Description, {
            { Log.Action, [&S, Id, Action = Log.Action]() { Complete(S, Id, FString(Action) + TEXT(" 완료")); } }
        });
        return true;
    }
    return false;
}

void Analyze(FAstroSession& S, const FString& Id)
{
    struct FSignal
    {
        const TCHAR* Id;
        const TCHAR* Result;
        const TCHAR* Clue = nullptr;
        const TCHAR* Choices[3] = {};
        int32 Answer = 0;
    };
    static constexpr FSignal Signals[] = {
        { TEXT("q-S0"), TEXT("기준광 8단위 · 서쪽 반사판으로 이동") },
        { TEXT("q-S1"), TEXT("광학 필터 회수 · 반사 효율 75%"),
          TEXT("첫 지점의 빛은 8단위, 여기서 회수한 빛은 6단위입니다. 통과한 빛의 비율과 같은 필터를 고르세요."),
          { TEXT("25% 필터"), TEXT("75% 필터"), TEXT("50% 필터") }, 1 },
        { TEXT("q-R0"), TEXT("구동 코일 회수 · 비상 제동이 먼저 작동했다"),
          TEXT("바퀴의 발열 기록은 정지 9초 전, 운전석은 11초 전부터 비어 있었습니다. 어떤 회로가 브레이크를 작동시켰을까요?"),
          { TEXT("무인 제동 회로"), TEXT("운전석 페달") }, 0 },
        { TEXT("q-O0"), TEXT("송신부 회수 · 분화구 오르막 유도선 발견"),
          TEXT("소명의 신호는 짧게 두 번, 길게 한 번입니다. 같은 순서의 반송파를 중계로에 연결하세요."),
          { TEXT("장 · 단 · 단"), TEXT("단 · 장 · 단"), TEXT("단 · 단 · 장") }, 2 },
        { TEXT("q-H0"), TEXT("착륙 기준점 확보 · 중앙 데크와 교대선 동기화") },
        { TEXT("q-H1"), TEXT("호숫가의 예비 배관에서 뿌리의 맥동 감지") },
        { TEXT("q-H2"), TEXT("창가 21°C · 온실의 잎이 열을 잡아 준다") },
        { TEXT("q-S2"), TEXT("지지대 1칸 침하 · 서쪽 능선길 점검 요청") },
        { TEXT("q-R1"), TEXT("로버가 동쪽으로 우회했다 · 로버 시험로 잠금 해제") },
        { TEXT("q-R2"), TEXT("날개 좌우의 압력 차 0 · 상승 기류를 확인하자") },
        { TEXT("q-O1"), TEXT("첫 반향 0.4초 · 승강기 쪽에서 더 강하다") },
        { TEXT("q-O2"), TEXT("둘째 반향 0.8초 · 음영분지 외벽과 일치") }
    };
    for (const auto& Signal : Signals)
    {
        if (Signal.Id != Id) continue;
        if (!Signal.Clue)
        {
            Complete(S, Id, Signal.Result);
            return;
        }
        TArray<FAstroChoice> Choices;
        for (int32 I = 0; I < 3 && Signal.Choices[I]; ++I)
        {
            Choices.Add({ Signal.Choices[I], [&S, Id, I, &Signal]()
            {
                if (I == Signal.Answer) Complete(S, Id, Signal.Result);
                else
                {
                    Analyze(S, Id);
                    S.Notify(TEXT("파형이 일치하지 않습니다. 관측값을 다시 대조하세요."));
                }
            } });
        }
        S.Panel(TEXT("Q · 주파수 분석"), Signal.Clue, MoveTemp(Choices));
        return;
    }
}

void Aim(FAstroSession& S)
{
    if (const auto* Gate = S.Find(Target(S))) S.Face(Gate->Position);
}
}

void Import(FAstroSession& S)
{
    for (const FString& Flag : S.Flags)
    {
        if (Flag.StartsWith(TEXT("track:")))
        {
            const FString Pin = Flag.Mid(6);
            const int32 Retry = CourseIndex(Pin);
            if (Retry != INDEX_NONE && S.Has(Pin)) S.Set(TEXT("pin"), JobCount + Retry + 1);
            else if (Pin.Len() == 1 && Pin[0] >= '0' && Pin[0] < '0' + JobCount)
                S.Set(TEXT("pin"), Pin[0] - '0' + 1);
        }
        else if (Flag.StartsWith(TEXT("best:dash-")))
        {
            for (const auto& Course : Courses)
            {
                const FString Key = FString(TEXT("best:")) + Course.Id;
                if (!Flag.StartsWith(Key + TEXT(":"))) continue;
                const auto Value = Flag.Mid(Key.Len() + 1);
                const int32 Ticks = FCString::Atoi(*Value);
                if (Ticks > 0 && Value.IsNumeric()) S.Set(Key, Ticks);
            }
        }
    }
}

int32 CompletedContracts(const FAstroSession& S)
{
    const int32 Grants = S.Count(TEXT("grants"));
    int32 Count = 0;
    for (int32 I = 0; I < JobCount; ++I)
        if (Grants & (1 << I)) ++Count;
    return Count;
}

void Journal(FAstroSession& S)
{
    const auto Goal = Campaign(S);
    const int32 Number = Goal.Chapter ? Goal.Chapter : 7;
    FString Body = FString::Printf(TEXT("제%d장 · %s\n%s"), Number, Chapters[Number - 1].Title, *Goal.Label);
    if (S.Count(TEXT("pin")) || IsRacing(S)) Body += FString(TEXT("\n추적 중 · ")) + Objective(S);
    TArray<FAstroChoice> Choices;
    if (S.Count(TEXT("pin"))) Choices.Add({ TEXT("메인 퀘스트 추적"), [&S]() { Track(S, 0); } });
    Choices.Add({ TEXT("기지 근무 일지"), [&S, Number]() { ChapterPage(S, Number); } });
    Choices.Add({ TEXT("승무원의 편지"), [&S]() { JobList(S); } });
    Choices.Add({ TEXT("달리기 기록"), [&S]() { CourseBook(S); } });
    Choices.Add({ TEXT("탐사 기록"), [&S]() { Archive(S); } });
    if (S.Has(TEXT("H02"))) Choices.Add({ TEXT("기지와 원정"), [&S]() { AstroBase::Menu(S); } });
    S.Panel(TEXT("탐사 일지"), Body, MoveTemp(Choices));
}

bool Interact(FAstroSession& S, const FString& Id)
{
    if (Id == TEXT("B-terminal") && Tracked(S).bCommission)
    {
        Assemble(S, 0);
        return true;
    }
    if (Report(S, Id) || Crew(S, Id)) return true;
    const auto* Point = S.Find(Id);
    if (!Point || Point->Kind == TEXT("construction") || Point->Kind == TEXT("facility") || Point->Kind == TEXT("entrance")) return false;
    if (Id == TEXT("H02") || Point->Kind == TEXT("exit"))
    {
        if (!S.Has(TEXT("H01"))) S.Notify(TEXT("먼저 서린에게 임무를 받으세요."));
        else if (Id == TEXT("H02") && !S.Has(Id)) Pressure(S, Id);
        else if (!S.Has(TEXT("H02"))) S.Notify(TEXT("에어록 훈련을 먼저 완료하세요."));
        else if ((Id == TEXT("R-H") || Id == TEXT("H-R")) && !S.Has(TEXT("R04")))
            S.Notify(TEXT("정비 격납구에서 화물 분기기를 복구하세요."));
        else S.Travel(Id == TEXT("H02") ? FString(TEXT("S")) : Id.Right(1));
        return true;
    }
    for (const auto& View : Views)
    {
        if (View.Id != Id) continue;
        Observe(S, View);
        return true;
    }

    if (Id == TEXT("H04")) Greenhouse(S);
    else if (Id == TEXT("S04")) Survey(S);
    else if (Id == TEXT("O05"))
    {
        S.Panel(TEXT("화물 승강기"), TEXT("화물 레일이 광학 자료실 앞으로 이어져 있습니다."), {
            { S.Has(Id) ? TEXT("광학 자료실로 이동") : TEXT("승강기 복구 후 이동"), [&S, Id]()
                {
                    S.Relocate(FVector2D(-14, -95));
                    Complete(S, Id, TEXT("광학 자료실 앞에 도착했습니다."));
                } }
        });
    }
    else if (S.Has(Id)) S.Notify(Point->Label + TEXT(" · 확인 완료"));
    else if (Id == TEXT("S02")) Pressure(S, Id);
    else if (Id == TEXT("R03") || Id == TEXT("H05")) Power(S, Id);
    else if (Id == TEXT("O03") || Id == TEXT("S05")) Align(S, Id);
    else if (Id == TEXT("H03"))
    {
        if (!S.Has(TEXT("S02")) || !S.Has(TEXT("R03")) || !S.Has(TEXT("O03")) || !HasBackup(S)) Incident(S);
        else S.Panel(TEXT("정지 직전의 14초"), TEXT("−14초  집전기 센서의 첫 이상 신호\n−03초  단비가 화물 전력 차단\n00초   통신 보호 정지"), {
            { TEXT("사고 경위 확정"), [&S, Id]() { Complete(S, Id, TEXT("분화구 관측구의 최종 전송실이 열렸습니다.")); } }
        });
    }
    else if (Id == TEXT("O06")) Ending(S);
    else return ReadLog(S, Id);
    return true;
}

bool IsRacing(const FAstroSession& S)
{
    return S.Relay.Gate > 0;
}

FString Target(const FAstroSession& S)
{
    if (IsRacing(S)) return FString::Printf(TEXT("%s-%d"), *S.Relay.Id, S.Relay.Gate);
    return Tracked(S).Id;
}

FString Objective(const FAstroSession& S)
{
    if (!IsRacing(S)) return Tracked(S).Label;
    const int32 Index = CourseIndex(S.Relay.Id);
    if (Index == INDEX_NONE) return Tracked(S).Label;
    return FString::Printf(TEXT("Shift · %s  %d / %d  %.1f초"), Courses[Index].Title,
        S.Relay.Gate, Courses[Index].Gates, S.Relay.Time);
}

void Scan(FAstroSession& S)
{
    if (IsRacing(S))
    {
        Aim(S);
        return;
    }
    const FString Id = Target(S);
    const auto* Signal = S.Find(Id);
    if (!Signal || Signal->Kind != TEXT("signal")) return;
    if (!S.Grounded)
    {
        S.Notify(TEXT("착지한 뒤 발신기를 스캔하세요."));
        return;
    }
    const bool bRoute = CourseIndex(Id) != INDEX_NONE;
    const bool bExtended = CompletedContracts(S) >= 6 || S.Has(TEXT("calibrated"));
    const int32 Radius = bRoute ? 3 : (bExtended ? 10 : 6);
    const auto Delta = Signal->Position - S.Position;
    const double Distance = Delta.Size();
    if (Distance > Radius)
    {
        constexpr const TCHAR* Headings[] = {
            TEXT("북"), TEXT("북동"), TEXT("동"), TEXT("남동"), TEXT("남"), TEXT("남서"), TEXT("서"), TEXT("북서")
        };
        const int32 Compass = (FMath::RoundToInt(FMath::Atan2(Delta.X, -Delta.Y) * 4.0 / UE_DOUBLE_PI) + 8) % 8;
        S.Notify(FString::Printf(TEXT("신호 포착 · %s쪽 %dm · %dm 이내에서 Q"), Headings[Compass], FMath::CeilToInt32(Distance), Radius));
        return;
    }
    S.Stop();
    if (!bRoute)
    {
        Analyze(S, Id);
        return;
    }
    S.Relay = {};
    S.Relay.Id = Id;
    S.Relay.Gate = 1;
    S.Relay.Last = S.Position;
    S.Energy = 100;
    Aim(S);
    S.Notify(TEXT("Shift + 이동 · 금빛 문을 순서대로 지나세요. Q로 다음 문을 바라봅니다."));
}

void Tick(FAstroSession& S, float Dt)
{
    if (!IsRacing(S)) return;
    auto& Run = S.Relay;
    const int32 Index = CourseIndex(Run.Id);
    const auto* Gate = S.Find(Target(S));
    if (!Gate || Index == INDEX_NONE || (Gate->Position - S.Position).SizeSquared() > 32.0 * 32.0)
    {
        Run = {};
        S.Notify(TEXT("코스를 벗어났습니다. 출발점에서 Q로 재시작하세요."));
        return;
    }
    const float Distance = static_cast<float>((S.Position - Run.Last).Size());
    Run.Last = S.Position;
    if (Run.Time > 0 || Distance > .001f) Run.Time += Dt;
    Run.Stride = S.Sprinting && S.Grounded && S.Path.IsEmpty() ? Run.Stride + Distance : 0.f;
    if ((Gate->Position - S.Position).SizeSquared() > 2.6 * 2.6)
    {
        Run.bWarned = false;
        return;
    }
    if (Run.Stride < 1.2f || Distance < .015f)
    {
        if (!Run.bWarned) S.Notify(TEXT("도움닫기가 필요합니다. Shift로 2m 이상 달리세요."));
        Run.bWarned = true;
        return;
    }
    S.Energy = FMath::Min(100.f, S.Energy + 12.f);
    if (Run.Gate < Courses[Index].Gates)
    {
        ++Run.Gate;
        Run.Stride = 0;
        Run.bWarned = false;
        return;
    }

    const FString Key = FString(TEXT("best:")) + Run.Id;
    const int32 Ticks = FMath::Max(1, FMath::RoundToInt32(Run.Time * 100.0));
    const bool bBest = !S.Count(Key) || Ticks < S.Count(Key);
    if (bBest) S.Set(Key, Ticks);
    S.Mark(Run.Id);
    if (S.Count(TEXT("pin")) == JobCount + Index + 1) S.Set(TEXT("pin"), 0);
    Run = {};
    S.Stop();
    if (S.Save())
        S.Notify(FString::Printf(TEXT("완주 %.2f초%s · J에서 재도전"), Ticks * .01, bBest ? TEXT(" · 개인 최고 기록!") : TEXT("")));
}
}

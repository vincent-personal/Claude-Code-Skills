import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SOCIAL } from '../../../../global';

// 영문 안내 페이지(/en) — "Korean church in Kuala Lumpur" 같은 영어 검색과 영어로 묻는 AI 에 답한다.
// 숨김 텍스트가 아니라 실제로 보이는 페이지다(화면 내용 = 구조화 데이터, 클로킹 금지).
// 사실(주소·예배 시간)은 한국어 페이지·index.html @graph·llms.txt 와 같은 값을 쓴다 — 바꿀 때 함께 바꾼다.
@Component({
  selector: 'app-view-english',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: './view-english.html',
})
export class ViewEnglishComponent {
  readonly youtube = SOCIAL.youtube;
  readonly instagram = SOCIAL.instagram;
  readonly mapUrl = 'https://www.google.com/maps/dir/?api=1&destination={{LAT}},{{LNG}}';

  readonly services = [
    { name: 'Sunday Worship (1st Service)', time: 'Sunday 9:00 AM', place: 'Main Sanctuary, Setapak · YouTube live' },
    { name: 'Sunday Worship (2nd Service)', time: 'Sunday 11:00 AM', place: 'Main Sanctuary, Setapak · YouTube live' },
    { name: 'Wednesday Service', time: 'Wednesday 10:00 AM', place: 'Youth Room' },
    { name: 'Friday “Majungmul” Worship', time: 'Friday 9:00 PM', place: 'Youth Room' },
    { name: 'Early Morning Prayer', time: 'Mon–Fri 5:30 AM', place: 'Zoom (ID 219 296 3725) · YouTube' },
  ];

  readonly ministries = [
    { name: 'Kindergarten', text: 'A first worship service where little ones meet God through songs and Bible stories.' },
    { name: 'Elementary', text: 'Children learn about God through His Word and enjoy worship with friends.' },
    { name: 'Youth', text: 'Teenagers find direction, identity and dreams in God’s Word.' },
    { name: 'Young Adults', text: 'Worship, Bible study and close fellowship for young adults living as salt and light.' },
  ];

  readonly faqs = [
    {
      q: 'Is there a Korean church in Kuala Lumpur?',
      a: 'Yes. {{ORG_NAME_EN}} ({{ORG_NAME}}) has held Korean-language worship services in Kuala Lumpur (Taman P Ramlee, Setapak) since 1988.',
    },
    { q: 'What time is the Sunday service?', a: 'Sunday worship is at 9:00 AM (1st service) and 11:00 AM (2nd service), Malaysia time.' },
    { q: 'Are services in English?', a: 'Services are held in Korean. Everyone is welcome — feel free to contact us on WhatsApp before your first visit.' },
    { q: 'Is there a program for children and youth?', a: 'Yes. Kindergarten, Elementary, Youth and Young Adults services are held every Sunday at 11:00 AM.' },
    { q: 'Can I join online?', a: 'Sunday services are streamed live on YouTube, and Early Morning Prayer is on Zoom and YouTube.' },
    { q: 'Which denomination is the church?', a: 'We belong to the Presbyterian Church in Korea (HapShin), 대한예수교장로회(합신).' },
    { q: 'Where can I park?', a: 'Parking at the church is limited. You may use the parking lot of the Chinese school right next to the church building on Sundays from 9:00 AM to 3:00 PM.' },
  ];
}
